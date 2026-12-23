import type { SourceItem } from "../../shared/types.ts";
import {
  isPrivateOrReservedIp,
  resolveAndValidatePublicUrl,
  safeFetchPublicText,
} from "../security/url-guard.ts";
import { ingestSocialReference } from "./social-ingestor.ts";

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMeta(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      "i",
    ),
  ];
  for (const regex of patterns) {
    const match = regex.exec(html);
    if (match?.[1]) {
      return decodeEntities(match[1]);
    }
  }
  return undefined;
}

function extractJsonLdBlocks(html: string): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed: unknown = JSON.parse(match[1] ?? "");
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object") blocks.push(item as Record<string, unknown>);
        }
      } else if (parsed && typeof parsed === "object") {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj["@graph"])) {
          for (const g of obj["@graph"]) {
            if (g && typeof g === "object") blocks.push(g as Record<string, unknown>);
          }
        } else {
          blocks.push(obj);
        }
      }
    } catch {
      // Ignore invalid JSON-LD snippets
    }
  }
  return blocks;
}

function toAbsoluteImageUrl(candidate: string, baseUrl: string): string | null {
  try {
    const resolved = new URL(candidate.trim(), baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    if (resolved.username || resolved.password) return null;
    const host = resolved.hostname.toLowerCase().replace(/\.+$/, "");
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
      return null;
    }
    const stripped = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
    if (/^[\d.:a-f]+$/i.test(stripped) && isPrivateOrReservedIp(stripped)) return null;
    if (resolved.pathname.toLowerCase().endsWith(".svg")) return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

export function extractWebPageMetadata(html: string, finalUrl: string): Omit<SourceItem, "id" | "createdAt"> {
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const ogTitle = extractMeta(html, "og:title");
  const ogDesc = extractMeta(html, "og:description") || extractMeta(html, "description");
  const ogImage = extractMeta(html, "og:image");

  const jsonLd = extractJsonLdBlocks(html);
  const productLd = jsonLd.find((block) => {
    const t = String(block["@type"] ?? "").toLowerCase();
    return t.includes("product");
  });

  let title =
    (typeof productLd?.name === "string" ? decodeEntities(productLd.name) : undefined) ||
    ogTitle ||
    (titleTag ? decodeEntities(titleTag) : undefined) ||
    new URL(finalUrl).hostname;

  const description =
    (typeof productLd?.description === "string"
      ? decodeEntities(productLd.description)
      : undefined) || ogDesc;

  let priceLabel: string | undefined;
  const offers = productLd?.offers;
  const firstOffer = Array.isArray(offers)
    ? (offers[0] as Record<string, unknown> | undefined)
    : offers && typeof offers === "object"
      ? (offers as Record<string, unknown>)
      : undefined;

  if (firstOffer) {
    const rawPrice = firstOffer.price ?? firstOffer.lowPrice;
    const currency = typeof firstOffer.priceCurrency === "string" ? firstOffer.priceCurrency : "";
    if (rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== "") {
      const numeric = Number(rawPrice);
      if (Number.isFinite(numeric) && numeric > 0) {
        const formatted = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(numeric);
        priceLabel = currency ? `$${formatted} ${currency}` : `$${formatted}`;
      }
    }
  }

  const imageSet = new Set<string>();
  const pushImg = (raw: unknown) => {
    if (typeof raw === "string") {
      const abs = toAbsoluteImageUrl(raw, finalUrl);
      if (abs) imageSet.add(abs);
    } else if (Array.isArray(raw)) {
      for (const item of raw) pushImg(item);
    } else if (raw && typeof raw === "object" && typeof (raw as { url?: unknown }).url === "string") {
      pushImg((raw as { url: string }).url);
    }
  };

  pushImg(productLd?.image);
  pushImg(ogImage);

  // Pull up to 6 visible <img> src URLs as fallback product/brand imagery
  const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
  let imgMatch: RegExpExecArray | null;
  while ((imgMatch = imgRegex.exec(html)) !== null && imageSet.size < 6) {
    if (imgMatch[1]) {
      pushImg(imgMatch[1]);
    }
  }

  // Extract concise visible copy (headings + paragraphs) for AI context
  const textSnippets: string[] = [];
  const blockRegex = /<(?:h1|h2|h3|p)[^>]*>([\s\S]*?)<\/(?:h1|h2|h3|p)>/gi;
  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = blockRegex.exec(html)) !== null && textSnippets.length < 10) {
    const stripped = decodeEntities((blockMatch[1] ?? "").replace(/<[^>]+>/g, " "));
    if (stripped.length >= 12 && stripped.length <= 240) {
      textSnippets.push(stripped);
    }
  }

  title = title.slice(0, 140);

  return {
    kind: "web",
    title,
    url: finalUrl,
    description: description?.slice(0, 400),
    priceLabel,
    images: Array.from(imageSet).slice(0, 6),
    transcriptOrCopy: textSnippets.join(" · ").slice(0, 1200) || undefined,
  };
}

export async function ingestWebUrl(
  rawUrl: string,
  fetchImpl?: typeof fetch,
): Promise<SourceItem> {
  if (!fetchImpl) {
    const validated = await resolveAndValidatePublicUrl(rawUrl);
    const host = validated.url.hostname.toLowerCase();
    if (host === "instagram.com" || host.endsWith(".instagram.com") || host === "instagr.am") {
      return ingestSocialReference({ platform: "instagram", url: validated.url.toString() });
    }
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
      return ingestSocialReference({ platform: "tiktok", url: validated.url.toString() });
    }
  }
  const { finalUrl, text } = await safeFetchPublicText(rawUrl, { fetchImpl });
  const extracted = extractWebPageMetadata(text, finalUrl);
  return {
    id: `src-${crypto.randomUUID().slice(0, 10)}`,
    ...extracted,
    createdAt: new Date().toISOString(),
  };
}
