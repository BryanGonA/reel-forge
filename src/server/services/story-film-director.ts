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
  Avatar3DConfigSchema,
  AvatarEmotionSchema,
  StoryCameraMoveSchema,
  StoryProp3DSchema,
  StoryShotEngineSchema,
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
        emotion: AvatarEmotionSchema,
        cameraMove: StoryCameraMoveSchema,
        prop3d: StoryProp3DSchema,
        scultaPipeCode: z.string().optional(),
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

function defaultScultaPropRecipe(prop3d: StoryFilmShot["prop3d"]): string {
  switch (prop3d) {
    case "bottle":
      return [
        "# Sculta-Pipe: Botella / Envase 3D para escena narrativa",
        "cylinder(r=32, h=140, segments=48)",
        "  |> fillet(select=top_rim, r=6)",
        "  |> union(cylinder(r=14, h=28, segments=32) |> translate(z=140))",
      ].join("\n");
    case "floating-card":
      return [
        "# Sculta-Pipe: Sticker / Tarjeta 3D con bisel",
        "box(w=86, d=8, h=118)",
        "  |> fillet(select=all_edges, r=3)",
      ].join("\n");
    case "gift-box":
    case "sculta-glb":
      return [
        "# Sculta-Pipe: Caja de empaque 3D para escena de producto",
        "box(w=90, d=90, h=95)",
        "  |> fillet(select=vertical_edges, r=8)",
        "  |> fillet(select=top_rim, r=3)",
      ].join("\n");
    default:
      return "";
  }
}

export function buildDefaultAvatar3D(brand: BrandProfile, avatar?: BrandAvatar | null) {
  if (avatar?.avatar3d) {
    return Avatar3DConfigSchema.parse(avatar.avatar3d);
  }
  return Avatar3DConfigSchema.parse({
    skinColor: "#F2C4A2",
    hairColor: "#241916",
    outfitColor: brand.accentColor || "#E63956",
    accentColor: brand.highlightColor || "#F5C451",
    accessory: "glasses",
  });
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
  const avatar3d = buildDefaultAvatar3D(params.brand, params.avatar);
  const avatarName = params.avatar?.name || "Presentador 3D";
  const cleanPremise =
    params.premise.trim() ||
    `Historia sobre cómo ${params.brand.name} transforma la primera impresión de cada pedido`;

  let aiDraft: z.infer<typeof GeneratedStoryFilmSchema> | null = null;

  if (params.apiKey?.trim()) {
    const aiRes = await callGeminiStructuredJson({
      apiKey: params.apiKey,
      preferredModel: params.textModel,
      systemInstruction: [
        "You are a 3D Storytelling Director & Motion Producer applying Shot-Routing (AI Motion Studio architecture) + Behavioral Marketing.",
        buildMarketingPromptBlock(angle),
        "Design a tight 4-shot narrative Video-Story (16–22s total) where an expressive 3D Brand Avatar tells a compelling mini-story with clear beats:",
        "- Shot Routing (`engine`): choose `avatar-3d` (3D character acting & speaking with lip-sync + optional 3D prop), `product-3d` (macro 3D hero reveal of the product/prop), or `motion-title` (bold kinetic typography beat).",
        "- Recommended 4-shot arc: (1) Hook (`avatar-3d`, excited/surprised, close-up or dolly-in), (2) Conflict/Tension (`motion-title` or `avatar-3d` thinking), (3) 3D Hero Reveal (`product-3d`, orbit/hero-sweep, with a clean `scultaPipeCode` prop recipe), (4) Payoff & CTA (`avatar-3d`, confident/happy, wide-stage or dolly-in).",
        "- Every shot must have crisp spoken `dialogue` in natural neutral Spanish (10–20 words per shot so lip-sync feels punchy), short `onScreenHeadline` (4–7 words), and short `eyebrow` (2–3 words).",
        "- Respect brand guardrails strictly. Never invent fake prices or unverified claims.",
        "- Design a bespoke `artDirection` (never `real-video`) tailored to this brand.",
        "- Return ONLY valid JSON.",
      ].join("\n"),
      input: [
        `Brand: ${params.brand.name} (${params.brand.instagramHandle})`,
        `Niche: ${params.brand.niche}`,
        `Audience: ${params.brand.audience}`,
        `Tone: ${params.brand.tone}`,
        `Guardrails: ${params.brand.guardrails}`,
        `Offer: ${params.brand.freeShippingNote}`,
        `Avatar character: ${avatarName} (${params.avatar?.role || "Presentador de marca"})`,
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
                engine: { type: "string", enum: ["avatar-3d", "product-3d", "motion-title"] },
                durationSeconds: { type: "number" },
                dialogue: { type: "string" },
                onScreenHeadline: { type: "string" },
                eyebrow: { type: "string" },
                emotion: {
                  type: "string",
                  enum: ["happy", "excited", "surprised", "thinking", "confident"],
                },
                cameraMove: {
                  type: "string",
                  enum: ["close-up", "orbit", "dolly-in", "wide-stage", "hero-sweep"],
                },
                prop3d: {
                  type: "string",
                  enum: ["none", "bottle", "gift-box", "floating-card", "sculta-glb"],
                },
                scultaPipeCode: { type: "string" },
              },
              required: [
                "title",
                "engine",
                "durationSeconds",
                "dialogue",
                "onScreenHeadline",
                "eyebrow",
                "emotion",
                "cameraMove",
                "prop3d",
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

  const defaultProp: StoryFilmShot["prop3d"] = /(botella|envase|frasco|termo)/.test(
    cleanPremise.toLowerCase(),
  )
    ? "bottle"
    : /(sticker|tarjeta|etiqueta|carta)/.test(cleanPremise.toLowerCase())
      ? "floating-card"
      : "gift-box";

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
          emotion: s.emotion,
          cameraMove: s.cameraMove,
          prop3d: s.prop3d,
          scultaPipeCode: s.scultaPipeCode?.trim() || defaultScultaPropRecipe(s.prop3d),
          textureImageSrc: images[idx % Math.max(1, images.length)],
          aiVideoPrompt: `${s.onScreenHeadline || s.title}. Cinematic studio shot for ${params.brand.name}, clean lighting, smooth camera movement.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        };
      })
    : [
        {
          id: "shot-1",
          title: "Gancho del narrador",
          engine: "avatar-3d",
          durationSeconds: 4,
          eyebrow: "ESCENA 1 · GANCHO",
          onScreenHeadline: fw.hookTemplates[0] || "¿Por qué todos recuerdan este detalle?",
          dialogue: `¿Alguna vez viste un pedido y supiste al instante de qué marca era? Hoy te muestro el secreto detrás de ${params.brand.name}.`,
          emotion: "excited",
          cameraMove: "dolly-in",
          prop3d: defaultProp,
          scultaPipeCode: defaultScultaPropRecipe(defaultProp),
          textureImageSrc: images[0],
          aiVideoPrompt: `Cinematic close-up of a custom branded package from ${params.brand.name} opening on a clean studio desk, warm directional light, no text.`,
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
          emotion: "thinking",
          cameraMove: "close-up",
          prop3d: "none",
          scultaPipeCode: "",
          textureImageSrc: images[1] ?? images[0],
          aiVideoPrompt: `Moody editorial shot contrasting an unbranded plain box with a vibrant custom design studio desk, smooth slow dolly-in.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        },
        {
          id: "shot-3",
          title: "Revelación 3D del producto",
          engine: "product-3d",
          durationSeconds: 4.5,
          eyebrow: "REVELACIÓN 3D",
          onScreenHeadline:
            cleanPremise.length <= 44 ? cleanPremise : `Hecho para destacar con ${params.brand.name}`,
          dialogue: `Cuando cuidas el acabado y la presentación en cada entrega, el cliente presume tu marca antes de abrir el paquete.`,
          emotion: "surprised",
          cameraMove: "orbit",
          prop3d: defaultProp,
          scultaPipeCode: defaultScultaPropRecipe(defaultProp),
          textureImageSrc: images[0],
          aiVideoPrompt: `Macro hero orbit shot of ${cleanPremise}, tactile luxury packaging textures, golden rim light, crisp shallow depth of field.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        },
        {
          id: "shot-4",
          title: "Cierre y llamada a la acción",
          engine: "avatar-3d",
          durationSeconds: 4,
          eyebrow: "TU TURNO",
          onScreenHeadline: `Pide el tuyo en ${params.brand.name}`,
          dialogue: `${fw.ctaTrigger} Escríbenos ahora y diseñamos tu próximo pedido con sello propio.`,
          emotion: "confident",
          cameraMove: "wide-stage",
          prop3d: defaultProp,
          scultaPipeCode: defaultScultaPropRecipe(defaultProp),
          textureImageSrc: images[0],
          aiVideoPrompt: `Bright upbeat lifestyle closing shot of hands holding a finished custom order from ${params.brand.name}, natural sunlight, gentle smile.`,
          aiVideoQuality: "720p",
          aiVideoMuted: true,
        },
      ];

  const totalDuration = Math.max(
    6,
    Math.min(
      60,
      Number(shots.reduce((sum, s) => sum + s.durationSeconds, 0).toFixed(2)),
    ),
  );
  const fullScript = shots
    .map((s) => s.dialogue.trim())
    .filter(Boolean)
    .join(" <short pause> ");
  const estimatedCaptions = buildEstimatedCaptionsFromScript(fullScript, totalDuration);

  return {
    id,
    brandId: params.brand.id,
    title: aiDraft?.title || `Historia 3D: ${cleanPremise.slice(0, 56)}`,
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
      "Expressive, charismatic Latin American storyteller narrating an animated 3D brand story with crisp pacing.",
    seoCaption:
      aiDraft?.seoCaption ||
      `${cleanPremise}\n\n${fw.ctaTrigger}\n\n#${params.brand.slug.replace(/-/g, "")} #storytelling3d #branding`,
    renderProps: {
      id,
      brandName: params.brand.name,
      handle: params.brand.instagramHandle || params.brand.name,
      aspectRatio,
      fps: 30,
      durationSeconds: totalDuration,
      artDirection,
      avatar3d,
      avatarName,
      shots,
      captions: estimatedCaptions,
    },
    createdAt: now,
    updatedAt: now,
  };
}
