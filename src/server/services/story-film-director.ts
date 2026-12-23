import { z } from "zod";
import {
  deriveBrandArtDirection,
  ensureReadableArtDirection,
} from "../../shared/art-direction.ts";
import {
  buildMarketingPromptBlock,
  MARKETING_FRAMEWORKS,
} from "../../shared/marketing-frameworks.ts";
import {
  ArtDirectionSchema,
  StoryCameraMoveSchema,
  StoryShotEngineSchema,
  VisualStylePresetSchema,
  type BrandAvatar,
  type BrandProfile,
  type MarketingAngle,
  type StoryFilmAspect,
  type StoryFilmProject,
  type StoryFilmShot,
} from "../../shared/types.ts";
import { ART_DIRECTION_JSON_SCHEMA } from "./ai-director.ts";
import { callGeminiStructuredJson } from "./gemini-client.ts";
import { buildEstimatedCaptionsFromScript } from "./voice-engine.ts";

const GeneratedStoryFilmSchema = z.object({
  title: z.string(),
  marketingRationale: z.string(),
  voiceStyle: z.string(),
  seoCaption: z.string(),
  artDirection: ArtDirectionSchema.optional(),
  shots: z
    .array(
      z.object({
        title: z.string(),
        engine: StoryShotEngineSchema,
        durationSeconds: z.number().min(2).max(12),
        dialogue: z.string(),
        onScreenHeadline: z.string(),
        eyebrow: z.string(),
        cameraMove: StoryCameraMoveSchema,
        visualStylePreset: VisualStylePresetSchema.default("product-3d-octane"),
        aiVideoPrompt: z.string().default(""),
      }),
    )
    .min(3)
    .max(6),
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

export async function generateStoryFilmProject(params: {
  brand: BrandProfile;
  premise: string;
  aspectRatio?: StoryFilmAspect;
  angle?: MarketingAngle;
  avatar?: BrandAvatar | null;
  apiKey?: string;
  textModel?: string;
}): Promise<StoryFilmProject> {
  const now = new Date().toISOString();
  const id = `storyfilm-${crypto.randomUUID().slice(0, 8)}`;
  const aspectRatio: StoryFilmAspect = params.aspectRatio ?? "9:16";
  const angle: MarketingAngle = params.angle ?? "curiosity-gap";
  const fw = MARKETING_FRAMEWORKS[angle];
  const images = pickBrandImages(params.brand);
  const fallbackArt = deriveBrandArtDirection(params.brand, false);
  const avatarName = params.avatar?.name || params.brand.name;
  const cleanPremise =
    params.premise.trim() ||
    `Historia sobre cómo ${params.brand.name} transforma la primera impresión de cada pedido`;

  let aiDraft: z.infer<typeof GeneratedStoryFilmSchema> | null = null;

  if (params.apiKey?.trim()) {
    const aiRes = await callGeminiStructuredJson({
      apiKey: params.apiKey,
      preferredModel: params.textModel,
      systemInstruction: [
        "You are a Commercial Cinema & Storytelling Director designing a 4-shot Video-Story (16–22s total) with Shot Routing:",
        buildMarketingPromptBlock(angle),
        "Available shot engines:",
        "- `visual-scene`: photorealistic 2D/3D studio still (Nano Banana 3 or real brand photo) with smooth Ken Burns camera motion (`dolly-in`, `zoom-out`, `pan-left`, `pan-right`, `static`).",
        "- `ai-video`: cinematic video clip generated via Gemini Omni 1.2 Flash or Google Flow (great for hero product reveals and emotional B-roll).",
        "- `motion-title`: punchy editorial typography beat.",
        "Always write a rich English `aiVideoPrompt` (cinematic camera, lighting, tactile details, no text) for every shot so the user can generate either a 2D/3D Nano Banana image or a Gemini Omni video clip in 1 click.",
        "Keep spoken `dialogue` in natural neutral Spanish (10–18 words/shot), crisp `onScreenHeadline` (4–7 words), and short `eyebrow` (2–3 words). Respect brand guardrails strictly. Return ONLY valid JSON.",
      ].join("\n"),
      input: [
        `Brand: ${params.brand.name} (${params.brand.instagramHandle})`,
        `Niche: ${params.brand.niche}`,
        `Audience: ${params.brand.audience}`,
        `Tone: ${params.brand.tone}`,
        `Guardrails: ${params.brand.guardrails}`,
        `Offer: ${params.brand.freeShippingNote}`,
        `Format: ${aspectRatio}`,
        `Story Premise: ${cleanPremise}`,
      ].join("\n"),
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          marketingRationale: { type: "string" },
          voiceStyle: { type: "string" },
          seoCaption: { type: "string" },
          artDirection: ART_DIRECTION_JSON_SCHEMA,
          shots: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                engine: { type: "string", enum: ["visual-scene", "ai-video", "motion-title"] },
                durationSeconds: { type: "number" },
                dialogue: { type: "string" },
                onScreenHeadline: { type: "string" },
                eyebrow: { type: "string" },
                cameraMove: {
                  type: "string",
                  enum: ["dolly-in", "zoom-out", "pan-left", "pan-right", "static"],
                },
                visualStylePreset: {
                  type: "string",
                  enum: [
                    "product-3d-octane",
                    "pixar-toy-3d",
                    "editorial-lifestyle",
                    "studio-minimal",
                    "cinema-neon",
                    "sticker-cutout",
                  ],
                },
                aiVideoPrompt: { type: "string" },
              },
              required: [
                "title",
                "engine",
                "durationSeconds",
                "dialogue",
                "onScreenHeadline",
                "eyebrow",
                "cameraMove",
                "visualStylePreset",
                "aiVideoPrompt",
              ],
            },
          },
        },
        required: [
          "title",
          "marketingRationale",
          "voiceStyle",
          "seoCaption",
          "artDirection",
          "shots",
        ],
      },
      timeoutMs: 14_000,
    });

    if (aiRes.text) {
      try {
        aiDraft = GeneratedStoryFilmSchema.parse(JSON.parse(aiRes.text));
      } catch {
        aiDraft = null;
      }
    }
  }

  let artDirection = ensureReadableArtDirection(aiDraft?.artDirection, fallbackArt);
  if (artDirection.surfaceStyle === "real-video") {
    artDirection = { ...artDirection, surfaceStyle: "atelier-canvas" };
  }

  const shots: StoryFilmShot[] = aiDraft
    ? aiDraft.shots.map((s, idx) => {
        const clampedDur = Math.max(2, Math.min(12, Math.round(s.durationSeconds * 10) / 10));
        return {
          id: `shot-${idx + 1}`,
          title: s.title,
          engine: s.engine,
          durationSeconds: clampedDur,
          dialogue: s.dialogue,
          onScreenHeadline: s.onScreenHeadline,
          eyebrow: s.eyebrow,
          cameraMove: s.cameraMove,
          visualStylePreset: s.visualStylePreset,
          visualImageSrc: images[idx % Math.max(1, images.length)],
          aiVideoPrompt:
            s.aiVideoPrompt.trim() ||
            `Cinematic commercial studio shot of ${params.brand.name}: ${s.onScreenHeadline}, tactile materials, warm rim lighting, no text.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        };
      })
    : [
        {
          id: "shot-1",
          title: "Gancho visual",
          engine: "visual-scene",
          durationSeconds: 4,
          eyebrow: "ESCENA 1 · GANCHO",
          onScreenHeadline: fw.hookTemplates[0] || "¿Por qué todos recuerdan este detalle?",
          dialogue: `¿Alguna vez viste un pedido y supiste al instante de qué marca era? Hoy te muestro el secreto detrás de ${params.brand.name}.`,
          cameraMove: "dolly-in",
          visualStylePreset: "editorial-lifestyle",
          visualImageSrc: images[0],
          aiVideoPrompt: `Editorial lifestyle close-up of hands holding a vibrant custom branded package from ${params.brand.name}, warm golden sunlight, shallow depth of field, smooth dolly-in, no text.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        },
        {
          id: "shot-2",
          title: "El conflicto",
          engine: "motion-title",
          durationSeconds: 3.5,
          eyebrow: "EL ERROR COMÚN",
          onScreenHeadline: "Casi todos compiten solo por precio",
          dialogue:
            "El problema no es tu producto, es que sin una historia visual clara pasas completamente desapercibido.",
          cameraMove: "static",
          visualStylePreset: "studio-minimal",
          visualImageSrc: images[1] ?? images[0],
          aiVideoPrompt: `Moody minimalist studio comparison between a plain generic box and a sculpted custom brand package, soft directional shadows, no text.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        },
        {
          id: "shot-3",
          title: "Revelación 3D / Cine",
          engine: "visual-scene",
          durationSeconds: 4.5,
          eyebrow: "REVELACIÓN",
          onScreenHeadline:
            cleanPremise.length <= 44 ? cleanPremise : `Hecho para destacar con ${params.brand.name}`,
          dialogue: `Cuando cuidas el acabado y la presentación en cada entrega, el cliente presume tu marca antes de abrir el paquete.`,
          cameraMove: "pan-right",
          visualStylePreset: "product-3d-octane",
          visualImageSrc: images[0],
          aiVideoPrompt: `Octane 3D commercial hero product render showcasing ${cleanPremise}, tactile luxury glossy textures, soft rim lighting on alabaster plinth, smooth 180-degree orbital camera, no text.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        },
        {
          id: "shot-4",
          title: "Cierre y llamada a la acción",
          engine: "visual-scene",
          durationSeconds: 4,
          eyebrow: "TU TURNO",
          onScreenHeadline: `Pide el tuyo en ${params.brand.name}`,
          dialogue: `${fw.ctaTrigger} Escríbenos ahora y diseñamos tu próximo pedido con sello propio.`,
          cameraMove: "zoom-out",
          visualStylePreset: "studio-minimal",
          visualImageSrc: images[0],
          aiVideoPrompt: `Bright upbeat lifestyle closing shot of a finished custom order from ${params.brand.name} on a warm creative studio desk, natural sunlight, gentle camera pull-back, no text.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        },
      ];

  const totalDuration = Math.max(
    6,
    Math.min(60, Number(shots.reduce((sum, s) => sum + s.durationSeconds, 0).toFixed(2))),
  );
  const fullScript = shots
    .map((s) => s.dialogue.trim())
    .filter(Boolean)
    .join(" <short pause> ");
  const estimatedCaptions = buildEstimatedCaptionsFromScript(fullScript, totalDuration);

  return {
    id,
    brandId: params.brand.id,
    title: aiDraft?.title || `Video-Historia: ${cleanPremise.slice(0, 54)}`,
    premise: cleanPremise,
    aspectRatio,
    marketingAngle: angle,
    marketingRationale: aiDraft?.marketingRationale || fw.psychologyPrinciple,
    avatarId: params.avatar?.id,
    fullScript,
    voiceProvider: params.brand.defaultVoiceProvider,
    voiceName: params.avatar?.voiceName || params.brand.defaultVoiceName || "Zephyr",
    voiceStyle:
      aiDraft?.voiceStyle ||
      params.avatar?.voiceStyle ||
      "Expressive, charismatic Latin American storyteller narrating a commercial brand story with crisp pacing.",
    seoCaption:
      aiDraft?.seoCaption ||
      `${cleanPremise}\n\n${fw.ctaTrigger}\n\n#${params.brand.slug.replace(/-/g, "")} #storytelling #branding`,
    renderProps: {
      id,
      brandName: params.brand.name,
      handle: params.brand.instagramHandle || params.brand.name,
      aspectRatio,
      fps: 30,
      durationSeconds: totalDuration,
      artDirection,
      avatarImageUrl: params.avatar?.referenceImageUrl || undefined,
      avatarName,
      shots,
      captions: estimatedCaptions,
    },
    createdAt: now,
    updatedAt: now,
  };
}
