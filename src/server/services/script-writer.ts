import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type {
  BackgroundTheme,
  BrandProfile,
  PostFormat,
  PostProject,
  PostSlide,
  ReelBeat,
  ReelProject,
} from "../../shared/types.ts";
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

export async function generateViralReelProject(params: {
  brand: BrandProfile;
  topic: string;
  backgroundTheme?: BackgroundTheme;
  apiKey?: string;
  textModel?: string;
}): Promise<ReelProject> {
  const now = new Date().toISOString();
  const id = `reel-${crypto.randomUUID().slice(0, 8)}`;
  const images = pickBrandImages(params.brand);
  const firstImg = images[0];
  const secondImg = images[1] ?? images[0];
  const primaryProduct = params.brand.sources.find((s) => s.kind === "web" || s.priceLabel);
  const bgTheme = params.backgroundTheme ?? params.brand.defaultBackground;

  let draft: z.infer<typeof GeneratedScriptSchema> | null = null;

  if (params.apiKey?.trim()) {
    const sourcesText = params.brand.sources
      .slice(0, 6)
      .map(
        (s) =>
          `- [${s.kind}] ${s.title}${s.priceLabel ? ` (${s.priceLabel})` : ""}: ${s.description ?? ""} ${s.transcriptOrCopy?.slice(0, 260) ?? ""}`,
      )
      .join("\n");

    const systemInstruction = [
      "You are a viral Instagram Reels & TikTok director applying the `reels-script` and `short-form-video` frameworks.",
      "Rules:",
      "- ONE sharp idea per Reel. Never list 4 unrelated catalog items.",
      "- Write in crisp, energetic neutral Spanish matching the brand tone.",
      "- Script length: 42 to 55 spoken words (~13–15 seconds total). Include 1 `<short pause>` and 1 `<gasp>` inline vocal tag for `gemini-3.8-flash-tts`.",
      "- Engineer a TRUE SEAMLESS SENTENCE LOOP where the final line feeds straight into the opening hook.",
      "- Include a clear DM-share trigger ('mándaselo a...').",
      "- On-screen headlines must work 100% ON MUTE and stay short (4–7 words max).",
      "- Respect brand guardrails strictly; NEVER invent prices or discounts.",
      "- SEO caption must put the target keyword in sentence 1 and end with 3–5 niche hashtags.",
      "- Return ONLY valid JSON matching the schema.",
    ].join("\n");

    const prompt = [
      `Brand: ${params.brand.name}`,
      `Niche: ${params.brand.niche}`,
      `Audience: ${params.brand.audience}`,
      `Tone: ${params.brand.tone}`,
      `Guardrails: ${params.brand.guardrails}`,
      `Offer / Free Shipping: ${params.brand.freeShippingNote}`,
      `User Topic / Goal: ${params.topic}`,
      `Brand Sources:\n${sourcesText || "(none)"}`,
    ].join("\n");

    try {
      const ai = new GoogleGenAI({ apiKey: params.apiKey.trim(), httpOptions: { timeout: 35_000 } });
      const res = await ai.interactions.create({
        model: params.textModel?.trim() || "gemini-4-hydrogen",
        system_instruction: systemInstruction,
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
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
            ],
          },
        },
        store: false,
      });

      if (res.output_text?.trim()) {
        draft = GeneratedScriptSchema.parse(JSON.parse(res.output_text));
      }
    } catch {
      draft = null;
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
  };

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
            zoomTo: 1.15,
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
    renderProps: {
      id,
      title: finalDraft.title,
      brandName: params.brand.name,
      fps: 30,
      durationSeconds,
      backgroundTheme: bgTheme,
      backgroundVideoSrc: pickLocalVideo(params.brand),
      accentColor: params.brand.accentColor,
      highlightColor: params.brand.highlightColor,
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
    accentColor: params.reel.renderProps.accentColor,
    highlightColor: params.reel.renderProps.highlightColor,
    caption: params.reel.seoCaption,
    slides,
    renderedPngs: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function generatePostFromResource(params: {
  brand: BrandProfile;
  topic: string;
  format?: PostFormat;
  slideCount?: number;
  backgroundTheme?: BackgroundTheme;
}): PostProject {
  const now = new Date().toISOString();
  const id = `post-${crypto.randomUUID().slice(0, 8)}`;
  const images = pickBrandImages(params.brand);
  const firstSource = params.brand.sources[0];
  const slideCount = Math.min(Math.max(params.slideCount ?? 4, 1), 4);
  const rawTheme = params.backgroundTheme ?? params.brand.defaultBackground;
  const theme = rawTheme === "real-video" ? "studio-paper" : rawTheme;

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
    accentColor: params.brand.accentColor,
    highlightColor: params.brand.highlightColor,
    caption: `${params.topic || params.brand.tagline}\n\n${params.brand.freeShippingNote}\nTienda: ${params.brand.websiteUrl || params.brand.instagramHandle}\n\n#${params.brand.slug.replace(/-/g, "")} #emprendedores #contenido`,
    slides: allSlides.slice(0, slideCount),
    renderedPngs: [],
    createdAt: now,
    updatedAt: now,
  };
}
