import type { SourceItem } from "../../shared/types.ts";
import { assertSafePublicUrl, safeFetchPublicText } from "../security/url-guard.ts";

export async function ingestSocialReference(params: {
  platform: "tiktok" | "instagram";
  url?: string;
  notesOrCaption?: string;
  fetchImpl?: typeof fetch;
}): Promise<SourceItem> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const now = new Date().toISOString();
  const cleanUrl = params.url?.trim() || "";
  const cleanNotes = params.notesOrCaption?.trim() || "";

  if (cleanUrl) {
    await assertSafePublicUrl(cleanUrl);
  }

  if (params.platform === "tiktok" && cleanUrl) {
    try {
      const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(cleanUrl)}`;
      const { text } = await safeFetchPublicText(oembedUrl, {
        maxBytes: 256 * 1024,
        timeoutMs: 8_000,
        fetchImpl: params.fetchImpl,
      });
      const data = JSON.parse(text) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      let safeThumb: string | undefined;
      if (typeof data.thumbnail_url === "string" && data.thumbnail_url.trim()) {
        try {
          safeThumb = (await assertSafePublicUrl(data.thumbnail_url)).toString();
        } catch {
          safeThumb = undefined;
        }
      }
      return {
        id: `src-${crypto.randomUUID().slice(0, 10)}`,
        kind: "tiktok",
        title: (data.title || `TikTok de ${data.author_name || "referencia"}`).slice(0, 140),
        url: cleanUrl,
        description: data.author_name ? `Creador TikTok: @${data.author_name}` : undefined,
        images: safeThumb ? [safeThumb] : [],
        transcriptOrCopy: [data.title, cleanNotes].filter(Boolean).join("\n\n").slice(0, 1200),
        createdAt: now,
      };
    } catch {
      // Fall through cleanly to manual/URL reference item
    }
  }

  if (params.platform === "instagram") {
    let handleHint = "";
    if (cleanUrl) {
      try {
        const u = new URL(cleanUrl);
        const seg = u.pathname.split("/").filter(Boolean)[0];
        if (seg && seg !== "p" && seg !== "reel" && seg !== "reels") {
          handleHint = `@${seg}`;
        }
      } catch {
        // Ignore
      }
    }
    return {
      id: `src-${crypto.randomUUID().slice(0, 10)}`,
      kind: "instagram",
      title: handleHint
        ? `Referencia Instagram ${handleHint}`
        : cleanNotes
          ? cleanNotes.slice(0, 72)
          : "Referencia de Instagram",
      url: cleanUrl || undefined,
      description:
        "Instagram bloquea lectura automática externa; se usa el caption/hook y clips que compartas.",
      images: [],
      transcriptOrCopy: cleanNotes.slice(0, 1500) || undefined,
      createdAt: now,
    };
  }

  return {
    id: `src-${crypto.randomUUID().slice(0, 10)}`,
    kind: params.platform,
    title: cleanNotes ? cleanNotes.slice(0, 72) : `Referencia ${params.platform}`,
    url: cleanUrl || undefined,
    images: [],
    transcriptOrCopy: cleanNotes.slice(0, 1500) || undefined,
    createdAt: now,
  };
}
