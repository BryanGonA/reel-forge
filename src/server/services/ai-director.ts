import { z } from "zod";
import {
  deriveBrandArtDirection,
  ensureReadableArtDirection,
} from "../../shared/art-direction.ts";
import {
  ArtDirectionSchema,
  type ArtDirection,
  type BrandProfile,
} from "../../shared/types.ts";
import { callGeminiStructuredJson } from "./gemini-client.ts";

export const ART_DIRECTION_JSON_SCHEMA = {
  type: "object",
  properties: {
    styleName: { type: "string" },
    rationale: { type: "string" },
    surfaceStyle: {
      type: "string",
      enum: [
        "atelier-canvas",
        "kinetic-editorial",
        "radiant-mesh",
        "luxury-dark",
        "soft-split",
        "real-video",
      ],
    },
    canvasBg: { type: "string" },
    secondaryBg: { type: "string" },
    inkColor: { type: "string" },
    mutedInkColor: { type: "string" },
    accentColor: { type: "string" },
    highlightColor: { type: "string" },
    cardBg: { type: "string" },
    fontMood: { type: "string", enum: ["playful", "editorial", "modern", "bold"] },
    cornerRadius: { type: "number" },
    frameStyle: {
      type: "string",
      enum: ["clean-shadow", "hairline", "editorial-border", "floating-glass"],
    },
  },
  required: [
    "styleName",
    "rationale",
    "surfaceStyle",
    "canvasBg",
    "secondaryBg",
    "inkColor",
    "mutedInkColor",
    "accentColor",
    "highlightColor",
    "cardBg",
    "fontMood",
    "cornerRadius",
    "frameStyle",
  ],
};

export async function designArtDirectionWithAI(params: {
  brand: BrandProfile;
  topic: string;
  instruction?: string;
  previousSurface?: ArtDirection["surfaceStyle"];
  allowRealVideo?: boolean;
  apiKey?: string;
  textModel?: string;
}): Promise<ArtDirection> {
  const fallback = deriveBrandArtDirection(
    params.brand,
    params.allowRealVideo ?? true,
    params.instruction,
    params.previousSurface,
  );
  const apiKey = params.apiKey?.trim();
  if (!apiKey) {
    return fallback;
  }

  const hasVideo =
    (params.allowRealVideo ?? true) && params.brand.sources.some((s) => s.kind === "local_video");

  const systemInstruction = [
    "You are an award-winning Creative Director designing a bespoke visual identity for a single Instagram Reel or Carousel.",
    "Never default to generic purple-on-white SaaS clichés or muddy dark blur.",
    "Choose a cohesive surfaceStyle, custom hex palette (6-digit #RRGGBB), fontMood, cornerRadius (12-42), and frameStyle that unmistakably match THIS brand's niche, audience, and emotional tone:",
    "- Craft/stickers/bakery/playful brands -> warm tactile `atelier-canvas` or `soft-split`, `playful` or `modern` typography, joyful saturated accent.",
    "- Luxury/coffee/fashion/architecture/editorial brands -> `luxury-dark` or serene `atelier-canvas`, `editorial` serif typography, `hairline` frames.",
    "- Tech/fitness/marketing/high-energy brands -> `kinetic-editorial`, `bold` or `modern` typography, crisp contrast.",
    "- Beauty/wellness/natural/skincare -> `radiant-mesh` or `soft-split`, organic warm neutrals, `clean-shadow`.",
    hasVideo
      ? "- This brand has uploaded real local video B-roll: you MAY choose `real-video` if the topic benefits from real footage."
      : "- Do NOT choose `real-video` because no local video clip is available (or this is a static Post).",
    "- Ensure strong contrast (>= 4.5:1) between inkColor and canvasBg. Write styleName (2-4 words) and rationale (1 concise sentence) in neutral Spanish.",
    "- Return ONLY valid JSON matching the schema.",
  ].join("\n");

  const prompt = [
    `Brand: ${params.brand.name}`,
    `Niche: ${params.brand.niche || "(general)"}`,
    `Audience: ${params.brand.audience || "(general)"}`,
    `Tone: ${params.brand.tone}`,
    `Brand Colors: accent=${params.brand.accentColor}, highlight=${params.brand.highlightColor}`,
    `Topic / Piece: ${params.topic}`,
    params.instruction?.trim() ? `User Creative Direction Request: ${params.instruction.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const aiRes = await callGeminiStructuredJson({
    apiKey,
    preferredModel: params.textModel,
    systemInstruction,
    input: prompt,
    schema: ART_DIRECTION_JSON_SCHEMA,
    timeoutMs: 14_000,
  });

  if (aiRes.text) {
    try {
      const parsed = ArtDirectionSchema.parse(JSON.parse(aiRes.text));
      const safe = ensureReadableArtDirection(parsed, fallback);
      if (!hasVideo && safe.surfaceStyle === "real-video") {
        return { ...safe, surfaceStyle: "atelier-canvas" };
      }
      return safe;
    } catch {
      // Fall through to smart deterministic fallback
    }
  }

  return fallback;
}

export type EnhanceMode = "prompt" | "script" | "caption" | "slide";

const EnhanceResultSchema = z.object({
  improvedText: z.string(),
  notes: z.string(),
  slideFields: z
    .object({
      eyebrow: z.string(),
      headline: z.string(),
      body: z.string(),
    })
    .optional(),
});

export interface EnhanceContentResult {
  improvedText: string;
  notes: string;
  usedAi: boolean;
  modelUsed?: string;
  slideFields?: {
    eyebrow: string;
    headline: string;
    body: string;
  };
}

export async function enhanceUserContentWithAI(params: {
  mode: EnhanceMode;
  brand: BrandProfile;
  inputText: string;
  slideContext?: { eyebrow: string; headline: string; body: string; role: string };
  apiKey?: string;
  textModel?: string;
}): Promise<EnhanceContentResult> {
  const cleanInput = params.inputText.trim();
  const apiKey = params.apiKey?.trim();

  const sourcesSummary = params.brand.sources
    .slice(0, 5)
    .map((s) => `- ${s.title}${s.priceLabel ? ` (${s.priceLabel})` : ""}: ${s.description ?? ""}`)
    .join("\n");

  const buildFallback = (reason: string): EnhanceContentResult => {
    const cleanTag = params.brand.slug.replace(/-/g, "");
    if (params.mode === "prompt") {
      const baseIdea = cleanInput || `el producto estrella de ${params.brand.name}`;
      return {
        improvedText:
          `Ángulo de alta retención sobre ${baseIdea}: arranca con una pregunta que detenga el scroll en 2 segundos, ` +
          `muestra el antes vs. después real con ${params.brand.name} y cierra en loop invitando a compartirlo por DM.`,
        notes: reason,
        usedAi: false,
      };
    }
    if (params.mode === "caption") {
      const hookLine = cleanInput.split("\n")[0]?.trim() || `Cómo destacar con ${params.brand.name}`;
      const handle = params.brand.instagramHandle || params.brand.name;
      return {
        improvedText:
          `${hookLine}\n\n` +
          `Descubre cómo ${params.brand.name} eleva cada detalle para tu marca. ` +
          `${params.brand.freeShippingNote ? `${params.brand.freeShippingNote}. ` : ""}` +
          `Guarda este contenido y envíaselo a quien lo necesite.\n\n` +
          `Más info en ${handle} · #${cleanTag} #branding #emprendimiento`,
        notes: reason,
        usedAi: false,
      };
    }
    if (params.mode === "slide" && params.slideContext) {
      return {
        improvedText: params.slideContext.headline.trim(),
        slideFields: {
          eyebrow: params.slideContext.eyebrow.toUpperCase().slice(0, 32),
          headline: params.slideContext.headline.trim(),
          body: params.slideContext.body.trim(),
        },
        notes: reason,
        usedAi: false,
      };
    }
    return {
      improvedText: cleanInput,
      notes: reason,
      usedAi: false,
    };
  };

  if (!apiKey) {
    return buildFallback(
      "Mejora base aplicada sin API. Conecta GEMINI_API_KEY en el Paso 1 para mejoras con Gemini.",
    );
  }

  const modeInstructions: Record<EnhanceMode, string> = {
    prompt: [
      "The user typed a rough topic or brief for a Reel or Post.",
      "Rewrite it into a sharp, high-retention creative brief (2-3 crisp sentences in neutral Spanish) tailored to this brand's niche, audience, and real catalog sources.",
      "Specify the concrete hook angle, the single core idea, and the emotional payoff. Never invent prices or discounts not in the brand context.",
    ].join("\n"),
    script: [
      "Rewrite the user's spoken Reel script using the `reels-script` and `short-form-video` retention framework:",
      "- 42 to 56 spoken words (~13-15 seconds total).",
      "- First sentence stops the scroll in under 2 seconds (zero greetings like 'Hola chicos').",
      "- Include 1 `<short pause>` and 1 `<gasp>` tag for expressive Gemini 3.8 TTS pacing.",
      "- End with a seamless infinite loop sentence that flows straight back into the opening hook + subtle DM-share trigger.",
      "- Respect brand guardrails strictly.",
    ].join("\n"),
    caption: [
      "Rewrite the Instagram/TikTok caption for maximum SEO discovery and saves/shares:",
      "- Put the primary search keyword naturally in sentence 1.",
      "- 2 short, high-value lines tailored to the brand tone.",
      "- Clear save/DM-share CTA + store/handle mention.",
      "- End with 3 to 5 laser-focused niche hashtags (no generic spam like #fyp #viral).",
      "- Respect brand guardrails strictly.",
    ].join("\n"),
    slide: [
      "Polish this Instagram Carousel/Post slide for instant readability on mobile:",
      "- `eyebrow`: 2-4 crisp uppercase words (no fluff).",
      "- `headline`: punchy 4-8 words max that communicate the whole point on mute.",
      "- `body`: 1 concise supporting sentence (max 120 chars).",
      "- Populate `slideFields` AND put the polished headline in `improvedText`.",
    ].join("\n"),
  };

  const prompt = [
    `Brand: ${params.brand.name}`,
    `Niche: ${params.brand.niche}`,
    `Audience: ${params.brand.audience}`,
    `Tone: ${params.brand.tone}`,
    `Guardrails: ${params.brand.guardrails}`,
    `Free Shipping / Offer: ${params.brand.freeShippingNote}`,
    `Website: ${params.brand.websiteUrl} | Handle: ${params.brand.instagramHandle}`,
    `Sources:\n${sourcesSummary || "(none)"}`,
    params.mode === "slide" && params.slideContext
      ? `Slide (${params.slideContext.role}):\neyebrow=${params.slideContext.eyebrow}\nheadline=${params.slideContext.headline}\nbody=${params.slideContext.body}`
      : `User Draft (${params.mode}):\n${cleanInput || "(empty — propose a strong one for this brand)"}`,
  ].join("\n");

  const aiRes = await callGeminiStructuredJson({
    apiKey,
    preferredModel: params.textModel,
    systemInstruction: `${modeInstructions[params.mode]}\nWrite in neutral professional Spanish matching the brand's tone. Return ONLY valid JSON.`,
    input: prompt,
    schema: {
      type: "object",
      properties: {
        improvedText: { type: "string" },
        notes: { type: "string" },
        slideFields: {
          type: "object",
          properties: {
            eyebrow: { type: "string" },
            headline: { type: "string" },
            body: { type: "string" },
          },
          required: ["eyebrow", "headline", "body"],
        },
      },
      required:
        params.mode === "slide"
          ? ["improvedText", "notes", "slideFields"]
          : ["improvedText", "notes"],
    },
    timeoutMs: 14_000,
  });

  if (aiRes.text) {
    try {
      const parsed = EnhanceResultSchema.parse(JSON.parse(aiRes.text));
      return {
        improvedText: parsed.improvedText.trim(),
        notes: `${parsed.notes.trim()} (${aiRes.modelUsed})`,
        usedAi: true,
        modelUsed: aiRes.modelUsed,
        slideFields: parsed.slideFields,
      };
    } catch {
      // Fall through cleanly
    }
  }

  return buildFallback(
    `${aiRes.errorSummary ?? "Gemini no respondió ahora"} — se aplicó mejora local instantánea.`,
  );
}
