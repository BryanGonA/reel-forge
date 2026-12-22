import { z } from "zod";
import {
  deriveBrandArtDirection,
  ensureReadableArtDirection,
  mapSurfaceToLegacyTheme,
} from "../../shared/art-direction.ts";
import {
  buildMarketingPromptBlock,
  MARKETING_FRAMEWORKS,
} from "../../shared/marketing-frameworks.ts";
import {
  ArtDirectionSchema,
  type ArtDirection,
  type BackgroundTheme,
  type BrandProfile,
  type MarketingAngle,
  type PostFormat,
  type PostProject,
  type PostSlide,
  type ReelBeat,
  type ReelProject,
} from "../../shared/types.ts";
import { ART_DIRECTION_JSON_SCHEMA } from "./ai-director.ts";
import { callGeminiStructuredJson } from "./gemini-client.ts";
import { buildEstimatedCaptionsFromScript } from "./voice-engine.ts";

const GeneratedScriptSchema = z.object({
  title: z.string(),
  script: z.string(),
  voiceStyle: z.string(),
  hookEyebrow: z.string(),
  hookHeadline: z.string(),
  versusEyebrow: z.string(),
  badTitle: z.string(),
  badSub: z.string(),
  goodTitle: z.string(),
  goodSub: z.string(),
  spotlightBadge: z.string(),
  spotlightHeadline: z.string(),
  collageBadge: z.string(),
  collageHeadline: z.string(),
  loopBadge: z.string(),
  loopHeadline: z.string(),
  seoCaption: z.string(),
  productionNotes: z.string(),
  artDirection: ArtDirectionSchema.optional(),
});

const GeneratedPostSchema = z.object({
  title: z.string(),
  caption: z.string(),
  artDirection: ArtDirectionSchema.optional(),
  slides: z
    .array(
      z.object({
        role: z.enum(["cover", "versus", "product", "value", "cta"]),
        eyebrow: z.string(),
        headline: z.string(),
        body: z.string(),
        badTitle: z.string().optional(),
        badSub: z.string().optional(),
        goodTitle: z.string().optional(),
        goodSub: z.string().optional(),
      }),
    )
    .min(1)
    .max(5),
});

function pickBrandImages(brand: BrandProfile): string[] {
  const images: string[] = [];
  for (const src of brand.sources) {
    if (src.kind === "local_photo" && src.localPath) {
      images.push(`/workspace-files/${src.localPath}`);
    }
    for (const img of src.images) {
      if (img && !images.includes(img)) images.push(img);
    }
  }
  return images;
}

function pickLocalVideo(brand: BrandProfile): string | undefined {
  const vid = brand.sources.find((s) => s.kind === "local_video" && s.localPath);
  return vid?.localPath ? `/workspace-files/${vid.localPath}` : undefined;
}

function pickLocalMusic(brand: BrandProfile): string | undefined {
  const mus = brand.sources.find((s) => s.kind === "local_music" && s.localPath);
  return mus?.localPath ? `/workspace-files/${mus.localPath}` : undefined;
}

function summarizeBrandSources(brand: BrandProfile): string {
  return brand.sources
    .slice(0, 6)
    .map(
      (s) =>
        `- [${s.kind}] ${s.title}${s.priceLabel ? ` (${s.priceLabel})` : ""}: ${s.description ?? ""} ${s.transcriptOrCopy?.slice(0, 260) ?? ""}`,
    )
    .join("\n");
}

export async function generateViralReelProject(params: {
  brand: BrandProfile;
  topic: string;
  backgroundTheme?: BackgroundTheme;
  marketingAngle?: MarketingAngle;
  avatarImageUrl?: string;
  apiKey?: string;
  textModel?: string;
}): Promise<ReelProject> {
  const now = new Date().toISOString();
  const id = `reel-${crypto.randomUUID().slice(0, 8)}`;
  const images = pickBrandImages(params.brand);
  const firstImg = images[0];
  const secondImg = images[1] ?? images[0];
  const localVideo = pickLocalVideo(params.brand);
  const primaryProduct = params.brand.sources.find((s) => s.kind === "web" || s.priceLabel);
  const fallbackArt = deriveBrandArtDirection(params.brand, Boolean(localVideo));
  const angle = params.marketingAngle ?? "loss-aversion";
  const fw = MARKETING_FRAMEWORKS[angle];

  let draft: z.infer<typeof GeneratedScriptSchema> | null = null;

  if (params.apiKey?.trim()) {
    const sourcesText = summarizeBrandSources(params.brand);

    const systemInstruction = [
      "You are BOTH an award-winning Creative Director and a viral Instagram Reels & TikTok director applying `reels-script`, `short-form-video`, and `marketing-psychology` frameworks.",
      buildMarketingPromptBlock(angle),
      "Content Rules:",
      "- ONE sharp, unforgettable idea per Reel. Never list unrelated catalog items.",
      "- Write in crisp, natural neutral Spanish matching the brand's exact tone and audience.",
      "- Script length: 42 to 55 spoken words (~13–15 seconds total). Include 1 `<short pause>` and 1 `<gasp>` vocal cue for `gemini-3.8-flash-tts`.",
      "- Engineer a TRUE SEAMLESS SENTENCE LOOP where the final line feeds straight into the opening hook.",
      "- Include a clear DM-share trigger ('mándaselo a...').",
      "- On-screen headlines must work 100% ON MUTE and stay punchy (4–7 words max).",
      "- Respect brand guardrails strictly; NEVER invent prices, discounts, or policies.",
      "- SEO caption must put the target keyword in sentence 1 and end with 3–5 niche hashtags.",
      "Art Direction Rules (`artDirection`):",
      "- Design a bespoke visual identity tailored specifically to THIS brand's niche, tone, and colors — do NOT reuse generic templates.",
      "- Choose custom 6-digit hex colors with strong readable contrast (>= 4.5:1 between inkColor and canvasBg).",
      localVideo
        ? "- This brand has local video B-roll; you may set surfaceStyle to `real-video` if footage fits the angle."
        : "- Do NOT pick `real-video` because no local video is uploaded.",
      "- Return ONLY valid JSON matching the schema.",
    ].join("\n");

    const prompt = [
      `Brand: ${params.brand.name}`,
      `Tagline: ${params.brand.tagline}`,
      `Niche: ${params.brand.niche}`,
      `Audience: ${params.brand.audience}`,
      `Tone: ${params.brand.tone}`,
      `Guardrails: ${params.brand.guardrails}`,
      `Offer / Free Shipping: ${params.brand.freeShippingNote}`,
      `Brand Colors: accent=${params.brand.accentColor}, highlight=${params.brand.highlightColor}`,
      `User Topic / Creative Brief: ${params.topic}`,
      `Brand Sources:\n${sourcesText || "(none)"}`,
    ].join("\n");

    const aiRes = await callGeminiStructuredJson({
      apiKey: params.apiKey.trim(),
      preferredModel: params.textModel,
      systemInstruction,
      input: prompt,
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          script: { type: "string" },
          voiceStyle: { type: "string" },
          hookEyebrow: { type: "string" },
          hookHeadline: { type: "string" },
          versusEyebrow: { type: "string" },
          badTitle: { type: "string" },
          badSub: { type: "string" },
          goodTitle: { type: "string" },
          goodSub: { type: "string" },
          spotlightBadge: { type: "string" },
          spotlightHeadline: { type: "string" },
          collageBadge: { type: "string" },
          collageHeadline: { type: "string" },
          loopBadge: { type: "string" },
          loopHeadline: { type: "string" },
          seoCaption: { type: "string" },
          productionNotes: { type: "string" },
          artDirection: ART_DIRECTION_JSON_SCHEMA,
        },
        required: [
          "title",
          "script",
          "voiceStyle",
          "hookEyebrow",
          "hookHeadline",
          "versusEyebrow",
          "badTitle",
          "badSub",
          "goodTitle",
          "goodSub",
          "spotlightBadge",
          "spotlightHeadline",
          "collageBadge",
          "collageHeadline",
          "loopBadge",
          "loopHeadline",
          "seoCaption",
          "productionNotes",
          "artDirection",
        ],
      },
      timeoutMs: 16_000,
    });
    if (aiRes.text) {
      try {
        draft = GeneratedScriptSchema.parse(JSON.parse(aiRes.text));
      } catch {
        draft = null;
      }
    }
  }

  const finalDraft = draft ?? {
    title: params.topic.trim() || `Cómo destacar con ${params.brand.name}`,
    script:
      `¿Por qué tantos clientes pasan de largo sin recordar tu marca? <short pause> ` +
      `Mira el detalle que cambia la percepción al instante. <gasp> ` +
      `Con ${primaryProduct?.title ?? params.brand.name} transformas una compra común en una experiencia que la gente comparte en historias. ` +
      `Guárdalo y mándaselo a alguien que todavía se pregunta...`,
    voiceStyle:
      "Confident, energetic Latin American creator speaking briskly and warmly for a viral 14-second Instagram Reel.",
    hookEyebrow: "SECRETO DE MARCA",
    hookHeadline: "¿POR QUÉ PASAN DE LARGO SIN RECORDARTE?",
    versusEyebrow: "EL DETALLE CLAVE",
    badTitle: "Sin identidad",
    badSub: "Te comparan solo por precio",
    goodTitle: `Con ${params.brand.name}`,
    goodSub: "Se ve premium y sube tus ventas",
    spotlightBadge: "PRODUCTO ESTRELLA",
    spotlightHeadline: primaryProduct?.title || params.brand.name,
    collageBadge: "EFECTO HISTORIAS",
    collageHeadline: "DETALLES QUE TUS CLIENTES PRESUMEN",
    loopBadge: "MÁNDASELO A UN AMIGO",
    loopHeadline: "QUE TODAVÍA SE PREGUNTA…",
    seoCaption: `${params.topic || params.brand.tagline}\n\nDescubre más en ${params.brand.websiteUrl || params.brand.instagramHandle}.\n\n#${params.brand.slug.replace(/-/g, "")} #emprendimiento #marketingdigital`,
    productionNotes:
      "Publicar primero como Trial Reel en Instagram. Agregar audio tendencia instrumental nativo al 10–15% en la app.",
    artDirection: fallbackArt,
  };

  let artDirection = ensureReadableArtDirection(finalDraft.artDirection, fallbackArt);
  if (!localVideo && artDirection.surfaceStyle === "real-video") {
    artDirection = { ...artDirection, surfaceStyle: "atelier-canvas" };
  }
  const legacyTheme = params.backgroundTheme ?? mapSurfaceToLegacyTheme(artDirection.surfaceStyle);

  const durationSeconds = 14.2;
  const beats: ReelBeat[] = [
    {
      atSeconds: 0,
      layout: "hook",
      eyebrow: finalDraft.hookEyebrow,
      headline: finalDraft.hookHeadline,
      imageSrc: firstImg,
    },
    {
      atSeconds: 2.3,
      layout: "versus",
      eyebrow: finalDraft.versusEyebrow,
      badTitle: finalDraft.badTitle,
      badSub: finalDraft.badSub,
      goodTitle: finalDraft.goodTitle,
      goodSub: finalDraft.goodSub,
      imageSrc: firstImg,
    },
    ...(firstImg
      ? [
          {
            atSeconds: 5.1,
            layout: "spotlight" as const,
            badge: finalDraft.spotlightBadge,
            headline: finalDraft.spotlightHeadline,
            priceLabel: primaryProduct?.priceLabel,
            imageSrc: firstImg,
            tiltDeg: -3,
            zoomTo: 1.14,
          },
        ]
      : []),
    ...(firstImg && secondImg
      ? [
          {
            atSeconds: 8.6,
            layout: "collage" as const,
            badge: finalDraft.collageBadge,
            headline: finalDraft.collageHeadline,
            imageLeftSrc: firstImg,
            imageRightSrc: secondImg,
            sublabel: params.brand.freeShippingNote || params.brand.tagline,
          },
        ]
      : []),
    {
      atSeconds: 11.4,
      layout: "loop_cta",
      badge: finalDraft.loopBadge,
      headline: finalDraft.loopHeadline,
      handle: params.brand.instagramHandle || params.brand.name,
      storeUrl: params.brand.websiteUrl.replace(/^https?:\/\//, ""),
      imageSrc: firstImg,
    },
  ];

  return {
    id,
    brandId: params.brand.id,
    title: finalDraft.title,
    script: finalDraft.script,
    voiceStyle: finalDraft.voiceStyle,
    voiceProvider: params.brand.defaultVoiceProvider,
    voiceName: params.brand.defaultVoiceName,
    seoCaption: finalDraft.seoCaption,
    productionNotes: finalDraft.productionNotes,
    marketingAngle: angle,
    marketingRationale: fw.psychologyPrinciple,
    renderProps: {
      id,
      title: finalDraft.title,
      brandName: params.brand.name,
      fps: 30,
      durationSeconds,
      backgroundTheme: legacyTheme,
      artDirection,
      backgroundVideoSrc: localVideo,
      avatarImageUrl: params.avatarImageUrl,
      accentColor: artDirection.accentColor,
      highlightColor: artDirection.highlightColor,
      musicSrc: pickLocalMusic(params.brand),
      showSafeZone: false,
      captions: buildEstimatedCaptionsFromScript(finalDraft.script, durationSeconds),
      beats,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function convertReelToPostProject(params: {
  brand: BrandProfile;
  reel: ReelProject;
  format?: PostFormat;
  singleSlideOnly?: boolean;
}): PostProject {
  const now = new Date().toISOString();
  const id = `post-${crypto.randomUUID().slice(0, 8)}`;
  const slides: PostSlide[] = [];

  for (const beat of params.reel.renderProps.beats) {
    if (beat.layout === "hook") {
      slides.push({
        id: `slide-${slides.length + 1}`,
        role: "cover",
        eyebrow: beat.eyebrow,
        headline: beat.headline,
        body: params.singleSlideOnly
          ? params.brand.tagline
          : "Desliza para ver el paso a paso →",
        imageSrc: beat.imageSrc,
      });
      if (params.singleSlideOnly) break;
    } else if (beat.layout === "versus") {
      slides.push({
        id: `slide-${slides.length + 1}`,
        role: "versus",
        eyebrow: beat.eyebrow,
        headline: "Antes vs Después",
        body: "Pequeños detalles multiplican el valor percibido de tu marca.",
        badTitle: beat.badTitle,
        badSub: beat.badSub,
        goodTitle: beat.goodTitle,
        goodSub: beat.goodSub,
        imageSrc: beat.imageSrc,
      });
    } else if (beat.layout === "spotlight") {
      slides.push({
        id: `slide-${slides.length + 1}`,
        role: "product",
        eyebrow: beat.badge,
        headline: beat.headline,
        body: params.brand.freeShippingNote || "Disponible en nuestra tienda online.",
        priceLabel: beat.priceLabel,
        imageSrc: beat.imageSrc,
      });
    } else if (beat.layout === "loop_cta") {
      slides.push({
        id: `slide-${slides.length + 1}`,
        role: "cta",
        eyebrow: beat.badge,
        headline: `Pídelo hoy en ${params.brand.name}`,
        body: "Guarda este carrusel y envíaselo a quien lo necesite.",
        imageSrc: beat.imageSrc,
      });
    }
  }

  if (slides.length === 0) {
    slides.push({
      id: "slide-1",
      role: "cover",
      eyebrow: params.brand.name,
      headline: params.reel.title,
      body: params.brand.tagline,
    });
  }

  const baseArt =
    params.reel.renderProps.artDirection ?? deriveBrandArtDirection(params.brand, false);
  const postArt: ArtDirection =
    baseArt.surfaceStyle === "real-video"
      ? { ...baseArt, surfaceStyle: "atelier-canvas" }
      : baseArt;

  const theme =
    params.reel.renderProps.backgroundTheme === "real-video"
      ? "studio-paper"
      : params.reel.renderProps.backgroundTheme;

  return {
    id,
    brandId: params.brand.id,
    sourceReelId: params.reel.id,
    title: `${params.singleSlideOnly ? "Post" : "Carrusel"}: ${params.reel.title}`,
    format: params.format ?? "4:5",
    backgroundTheme: theme,
    artDirection: postArt,
    accentColor: postArt.accentColor,
    highlightColor: postArt.highlightColor,
    caption: params.reel.seoCaption,
    slides,
    renderedPngs: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function generatePostFromResource(params: {
  brand: BrandProfile;
  topic: string;
  format?: PostFormat;
  slideCount?: number;
  backgroundTheme?: BackgroundTheme;
  marketingAngle?: MarketingAngle;
  apiKey?: string;
  textModel?: string;
}): Promise<PostProject> {
  const now = new Date().toISOString();
  const id = `post-${crypto.randomUUID().slice(0, 8)}`;
  const images = pickBrandImages(params.brand);
  const firstSource = params.brand.sources[0];
  const slideCount = Math.min(Math.max(params.slideCount ?? 4, 1), 4);
  const fallbackArt = deriveBrandArtDirection(params.brand, false);
  const angle = params.marketingAngle ?? "contrast-effect";
  const fw = MARKETING_FRAMEWORKS[angle];

  let aiDraft: z.infer<typeof GeneratedPostSchema> | null = null;

  if (params.apiKey?.trim()) {
    const sourcesText = summarizeBrandSources(params.brand);
    const systemInstruction = [
      "You are an editorial Creative Director and Instagram Carousel strategist applying `marketing-psychology` and `social-content`.",
      buildMarketingPromptBlock(angle),
      `Design a ${slideCount}-slide ${params.format ?? "4:5"} Instagram ${slideCount === 1 ? "single post" : "carousel"} tailored specifically to this brand's identity, niche, and audience.`,
      "Rules:",
      "- Write in crisp, high-impact neutral Spanish matching the brand tone.",
      "- Slide headlines must be 4–8 words max (instantly scannable on mobile).",
      "- Respect brand guardrails strictly; NEVER invent prices or discounts.",
      "- Choose a bespoke `artDirection` (never `real-video`) matching this brand's aesthetic with >= 4.5:1 text contrast.",
      "- SEO caption puts the primary keyword in sentence 1, ends with a save/share CTA and 3–5 niche hashtags.",
      "- Return ONLY valid JSON matching the schema.",
    ].join("\n");

    const prompt = [
      `Brand: ${params.brand.name}`,
      `Tagline: ${params.brand.tagline}`,
      `Niche: ${params.brand.niche}`,
      `Audience: ${params.brand.audience}`,
      `Tone: ${params.brand.tone}`,
      `Guardrails: ${params.brand.guardrails}`,
      `Offer / Free Shipping: ${params.brand.freeShippingNote}`,
      `Brand Colors: accent=${params.brand.accentColor}, highlight=${params.brand.highlightColor}`,
      `Requested slides: ${slideCount}`,
      `User Topic / Brief: ${params.topic}`,
      `Brand Sources:\n${sourcesText || "(none)"}`,
    ].join("\n");

    const aiRes = await callGeminiStructuredJson({
      apiKey: params.apiKey.trim(),
      preferredModel: params.textModel,
      systemInstruction,
      input: prompt,
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          caption: { type: "string" },
          artDirection: ART_DIRECTION_JSON_SCHEMA,
          slides: {
            type: "array",
            items: {
              type: "object",
              properties: {
                role: { type: "string", enum: ["cover", "versus", "product", "value", "cta"] },
                eyebrow: { type: "string" },
                headline: { type: "string" },
                body: { type: "string" },
                badTitle: { type: "string" },
                badSub: { type: "string" },
                goodTitle: { type: "string" },
                goodSub: { type: "string" },
              },
              required: ["role", "eyebrow", "headline", "body"],
            },
          },
        },
        required: ["title", "caption", "artDirection", "slides"],
      },
      timeoutMs: 16_000,
    });
    if (aiRes.text) {
      try {
        aiDraft = GeneratedPostSchema.parse(JSON.parse(aiRes.text));
      } catch {
        aiDraft = null;
      }
    }
  }

  let artDirection = ensureReadableArtDirection(aiDraft?.artDirection, fallbackArt);
  if (artDirection.surfaceStyle === "real-video") {
    artDirection = { ...artDirection, surfaceStyle: "atelier-canvas" };
  }

  const rawTheme = params.backgroundTheme ?? mapSurfaceToLegacyTheme(artDirection.surfaceStyle);
  const theme = rawTheme === "real-video" ? "studio-paper" : rawTheme;

  if (aiDraft && aiDraft.slides.length > 0) {
    const slides: PostSlide[] = aiDraft.slides.slice(0, slideCount).map((s, idx) => ({
      id: `slide-${idx + 1}`,
      role: s.role,
      eyebrow: s.eyebrow,
      headline: s.headline,
      body: s.body,
      priceLabel: s.role === "product" || slideCount === 1 ? firstSource?.priceLabel : undefined,
      imageSrc: s.role === "versus" ? undefined : images[idx % Math.max(1, images.length)],
      badTitle: s.badTitle,
      badSub: s.badSub,
      goodTitle: s.goodTitle,
      goodSub: s.goodSub,
    }));

    return {
      id,
      brandId: params.brand.id,
      title: aiDraft.title,
      format: params.format ?? "4:5",
      backgroundTheme: theme,
      artDirection,
      accentColor: artDirection.accentColor,
      highlightColor: artDirection.highlightColor,
      caption: aiDraft.caption,
      marketingAngle: angle,
      marketingRationale: fw.psychologyPrinciple,
      slides,
      renderedPngs: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  const allSlides: PostSlide[] = [
    {
      id: "slide-1",
      role: "cover",
      eyebrow: params.brand.name.toUpperCase(),
      headline: params.topic.trim() || firstSource?.title || "Eleva tu marca hoy",
      body:
        slideCount > 1
          ? "Desliza y guarda estas claves para tu negocio →"
          : firstSource?.description || params.brand.tagline,
      priceLabel: slideCount === 1 ? firstSource?.priceLabel : undefined,
      imageSrc: images[0],
    },
    {
      id: "slide-2",
      role: "versus",
      eyebrow: "EL CAMBIO REAL",
      headline: "Lo genérico pasa desapercibido",
      body: "Tu imagen comunica calidad antes de que el cliente lea el precio.",
      badTitle: "Presentación genérica",
      badSub: "Te comparan solo por el precio más bajo",
      goodTitle: `Con ${params.brand.name}`,
      goodSub: "Recuerdo de marca y recompra asegurada",
    },
    {
      id: "slide-3",
      role: "product",
      eyebrow: "FAVORITO DE LA TIENDA",
      headline: firstSource?.title || params.brand.name,
      body: firstSource?.description || params.brand.tagline,
      priceLabel: firstSource?.priceLabel,
      imageSrc: images[1] ?? images[0],
    },
    {
      id: "slide-4",
      role: "cta",
      eyebrow: params.brand.freeShippingNote || "HAZ TU PEDIDO HOY",
      headline: `Encuentra todo en ${params.brand.name}`,
      body: "Guarda este post y envíaselo a un amigo emprendedor.",
      imageSrc: images[0],
    },
  ];

  return {
    id,
    brandId: params.brand.id,
    title: `${slideCount === 1 ? "Post" : "Carrusel"}: ${params.topic.trim() || firstSource?.title || params.brand.name}`,
    format: params.format ?? "4:5",
    backgroundTheme: theme,
    artDirection,
    accentColor: artDirection.accentColor,
    highlightColor: artDirection.highlightColor,
    caption: `${params.topic || params.brand.tagline}\n\n${params.brand.freeShippingNote}\nTienda: ${params.brand.websiteUrl || params.brand.instagramHandle}\n\n#${params.brand.slug.replace(/-/g, "")} #emprendedores #contenido`,
    marketingAngle: angle,
    marketingRationale: fw.psychologyPrinciple,
    slides: allSlides.slice(0, slideCount),
    renderedPngs: [],
    createdAt: now,
    updatedAt: now,
  };
}
