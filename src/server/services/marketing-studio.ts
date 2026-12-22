import { z } from "zod";
import {
  deriveBrandArtDirection,
  ensureReadableArtDirection,
} from "../../shared/art-direction.ts";
import {
  buildFallbackMarketingAdvice,
  buildMarketingPromptBlock,
  MARKETING_FRAMEWORKS,
} from "../../shared/marketing-frameworks.ts";
import {
  ArtDirectionSchema,
  type BrandProfile,
  type MarketingAngle,
  type PostProject,
  type ReelProject,
  type StoryFrame,
  type StoryProject,
} from "../../shared/types.ts";
import { ART_DIRECTION_JSON_SCHEMA } from "./ai-director.ts";
import { callGeminiStructuredJson } from "./gemini-client.ts";
import { generatePostFromResource, generateViralReelProject } from "./script-writer.ts";

const MarketingAdviceSchema = z.object({
  angleLabel: z.string(),
  whyItWorks: z.string(),
  recommendedHook: z.string(),
  storyTip: z.string(),
  avoidMistake: z.string(),
});

const GeneratedStorySchema = z.object({
  title: z.string(),
  marketingRationale: z.string(),
  artDirection: ArtDirectionSchema.optional(),
  frames: z
    .array(
      z.object({
        kind: z.enum(["hook-poll", "tension", "behind-scenes", "product-drop", "dm-cta"]),
        stepLabel: z.string(),
        headline: z.string(),
        body: z.string(),
        stickerPrompt: z.string().optional(),
        pollOptionA: z.string().optional(),
        pollOptionB: z.string().optional(),
        ctaLabel: z.string().optional(),
      }),
    )
    .min(3)
    .max(5),
});

function pickBrandImages(brand: BrandProfile): string[] {
  const out: string[] = [];
  for (const s of brand.sources) {
    if (s.kind === "local_photo" && s.localPath) {
      out.push(`/workspace-files/${s.localPath}`);
    }
    for (const img of s.images) {
      if (img && !out.includes(img)) out.push(img);
    }
  }
  return out;
}

export async function generateMarketingAdvice(params: {
  brand: BrandProfile;
  topic: string;
  angle: MarketingAngle;
  apiKey?: string;
  textModel?: string;
}): Promise<{
  angleLabel: string;
  whyItWorks: string;
  recommendedHook: string;
  storyTip: string;
  avoidMistake: string;
  usedAi: boolean;
}> {
  const fallback = buildFallbackMarketingAdvice(params.brand, params.angle);
  if (!params.apiKey?.trim()) {
    return { ...fallback, usedAi: false };
  }

  const aiRes = await callGeminiStructuredJson({
    apiKey: params.apiKey,
    preferredModel: params.textModel,
    systemInstruction: [
      "You are a senior Behavioral Marketing Strategist applying `marketing-psychology` and `social-content` frameworks.",
      buildMarketingPromptBlock(params.angle),
      "Respond in sharp, practical neutral Spanish tailored to THIS brand. Never invent fake discounts or break brand guardrails. Return ONLY valid JSON.",
    ].join("\n"),
    input: [
      `Brand: ${params.brand.name}`,
      `Niche: ${params.brand.niche}`,
      `Audience: ${params.brand.audience}`,
      `Tone: ${params.brand.tone}`,
      `Guardrails: ${params.brand.guardrails}`,
      `Topic: ${params.topic || params.brand.tagline}`,
    ].join("\n"),
    schema: {
      type: "object",
      properties: {
        angleLabel: { type: "string" },
        whyItWorks: { type: "string" },
        recommendedHook: { type: "string" },
        storyTip: { type: "string" },
        avoidMistake: { type: "string" },
      },
      required: ["angleLabel", "whyItWorks", "recommendedHook", "storyTip", "avoidMistake"],
    },
    timeoutMs: 12_000,
  });

  if (aiRes.text) {
    try {
      return { ...MarketingAdviceSchema.parse(JSON.parse(aiRes.text)), usedAi: true };
    } catch {
      // Fall back cleanly
    }
  }
  return { ...fallback, usedAi: false };
}

export async function generateStoryArcProject(params: {
  brand: BrandProfile;
  topic: string;
  angle?: MarketingAngle;
  avatarImageUrl?: string;
  apiKey?: string;
  textModel?: string;
}): Promise<StoryProject> {
  const now = new Date().toISOString();
  const id = `story-${crypto.randomUUID().slice(0, 8)}`;
  const angle = params.angle ?? "curiosity-gap";
  const fw = MARKETING_FRAMEWORKS[angle];
  const images = pickBrandImages(params.brand);
  const fallbackArt = deriveBrandArtDirection(params.brand, false);

  let aiDraft: z.infer<typeof GeneratedStorySchema> | null = null;

  if (params.apiKey?.trim()) {
    const aiRes = await callGeminiStructuredJson({
      apiKey: params.apiKey,
      preferredModel: params.textModel,
      systemInstruction: [
        "You are an Instagram Stories Conversion Architect designing a 4-frame narrative Story Arc (9:16) that hooks attention and triggers DM replies.",
        buildMarketingPromptBlock(angle),
        "Rules:",
        "- Frame 1 (`hook-poll`): opens a curiosity/loss loop with a 2-option interactive poll (`pollOptionA`, `pollOptionB`).",
        "- Frame 2 (`tension` or `behind-scenes`): deepens the real problem or shows behind-the-scenes craft.",
        "- Frame 3 (`product-drop`): introduces the brand solution visually without sounding like a boring brochure.",
        "- Frame 4 (`dm-cta`): direct interactive DM keyword or link CTA (`ctaLabel`, `stickerPrompt`).",
        "- Keep headlines 4–8 words max (instantly readable in 2 seconds on a phone). Respect brand guardrails strictly.",
        "- Design a bespoke `artDirection` (never `real-video`) matching this brand.",
        "- Return ONLY valid JSON.",
      ].join("\n"),
      input: [
        `Brand: ${params.brand.name} (${params.brand.instagramHandle})`,
        `Niche: ${params.brand.niche}`,
        `Audience: ${params.brand.audience}`,
        `Tone: ${params.brand.tone}`,
        `Guardrails: ${params.brand.guardrails}`,
        `Offer: ${params.brand.freeShippingNote}`,
        `Topic: ${params.topic || params.brand.tagline}`,
      ].join("\n"),
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          marketingRationale: { type: "string" },
          artDirection: ART_DIRECTION_JSON_SCHEMA,
          frames: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kind: {
                  type: "string",
                  enum: ["hook-poll", "tension", "behind-scenes", "product-drop", "dm-cta"],
                },
                stepLabel: { type: "string" },
                headline: { type: "string" },
                body: { type: "string" },
                stickerPrompt: { type: "string" },
                pollOptionA: { type: "string" },
                pollOptionB: { type: "string" },
                ctaLabel: { type: "string" },
              },
              required: ["kind", "stepLabel", "headline", "body"],
            },
          },
        },
        required: ["title", "marketingRationale", "artDirection", "frames"],
      },
      timeoutMs: 14_000,
    });

    if (aiRes.text) {
      try {
        aiDraft = GeneratedStorySchema.parse(JSON.parse(aiRes.text));
      } catch {
        aiDraft = null;
      }
    }
  }

  let artDirection = ensureReadableArtDirection(aiDraft?.artDirection, fallbackArt);
  if (artDirection.surfaceStyle === "real-video") {
    artDirection = { ...artDirection, surfaceStyle: "atelier-canvas" };
  }

  const frames: StoryFrame[] = aiDraft
    ? aiDraft.frames.map((f, idx) => ({
        id: `frame-${idx + 1}`,
        ...f,
        imageSrc: images[idx % Math.max(1, images.length)],
        avatarImageSrc: idx === 0 || idx === aiDraft!.frames.length - 1 ? params.avatarImageUrl : undefined,
      }))
    : [
        {
          id: "frame-1",
          kind: "hook-poll",
          stepLabel: "1 · ENGANCHE",
          headline: fw.hookTemplates[0]!,
          body: `Cuéntanos rápido sobre ${params.topic || params.brand.name}:`,
          pollOptionA: "Me pasa seguido",
          pollOptionB: "Quiero mejorarlo hoy",
          imageSrc: images[0],
          avatarImageSrc: params.avatarImageUrl,
        },
        {
          id: "frame-2",
          kind: "tension",
          stepLabel: "2 · LA VERDAD",
          headline: "El detalle que cambia la decisión",
          body: `La mayoría compite solo bajando precio, pero el cliente recuerda cómo se siente recibir un pedido de ${params.brand.name}.`,
          imageSrc: images[1] ?? images[0],
        },
        {
          id: "frame-3",
          kind: "product-drop",
          stepLabel: "3 · SOLUCIÓN",
          headline: params.topic.trim() || `Hecho a la medida en ${params.brand.name}`,
          body: params.brand.freeShippingNote || params.brand.tagline || "Calidad y diseño pensados para destacar.",
          stickerPrompt: "Mira el resultado real ↑",
          imageSrc: images[0],
        },
        {
          id: "frame-4",
          kind: "dm-cta",
          stepLabel: "4 · ACCIÓN",
          headline: "¿Lo armamos para tu marca?",
          body: fw.ctaTrigger,
          stickerPrompt: "Responde «INFO» aquí ↓",
          ctaLabel: params.brand.instagramHandle || params.brand.name,
          imageSrc: images[0],
          avatarImageSrc: params.avatarImageUrl,
        },
      ];

  return {
    id,
    brandId: params.brand.id,
    title: aiDraft?.title || `Historias (${fw.label}): ${params.topic || params.brand.name}`,
    marketingAngle: angle,
    marketingRationale: aiDraft?.marketingRationale || fw.psychologyPrinciple,
    artDirection,
    frames,
    renderedPngs: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function generateExpressContentPack(params: {
  brand: BrandProfile;
  topic: string;
  angle: MarketingAngle;
  avatarImageUrl?: string;
  apiKey?: string;
  textModel?: string;
}): Promise<{
  reel: ReelProject;
  post: PostProject;
  story: StoryProject;
  advice: Awaited<ReturnType<typeof generateMarketingAdvice>>;
}> {
  const [reel, post, story, advice] = await Promise.all([
    generateViralReelProject({
      brand: params.brand,
      topic: params.topic,
      marketingAngle: params.angle,
      avatarImageUrl: params.avatarImageUrl,
      apiKey: params.apiKey,
      textModel: params.textModel,
    }),
    generatePostFromResource({
      brand: params.brand,
      topic: params.topic,
      format: "4:5",
      slideCount: 4,
      marketingAngle: params.angle,
      apiKey: params.apiKey,
      textModel: params.textModel,
    }),
    generateStoryArcProject({
      brand: params.brand,
      topic: params.topic,
      angle: params.angle,
      avatarImageUrl: params.avatarImageUrl,
      apiKey: params.apiKey,
      textModel: params.textModel,
    }),
    generateMarketingAdvice({
      brand: params.brand,
      topic: params.topic,
      angle: params.angle,
      apiKey: params.apiKey,
      textModel: params.textModel,
    }),
  ]);

  return { reel, post, story, advice };
}
