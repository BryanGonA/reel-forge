import { z } from "zod";

export const BackgroundThemeSchema = z.enum([
  "studio-paper",
  "color-blocks",
  "sunlit-mesh",
  "real-video",
]);
export type BackgroundTheme = z.infer<typeof BackgroundThemeSchema>;

export const MarketingAngleSchema = z.enum([
  "loss-aversion",
  "contrast-effect",
  "jobs-to-be-done",
  "social-proof",
  "curiosity-gap",
  "ikea-endowment",
]);
export type MarketingAngle = z.infer<typeof MarketingAngleSchema>;

export const ArtDirectionSurfaceSchema = z.enum([
  "atelier-canvas",
  "kinetic-editorial",
  "radiant-mesh",
  "luxury-dark",
  "soft-split",
  "real-video",
]);
export type ArtDirectionSurface = z.infer<typeof ArtDirectionSurfaceSchema>;

export const ArtDirectionFontMoodSchema = z.enum([
  "playful",
  "editorial",
  "modern",
  "bold",
]);
export type ArtDirectionFontMood = z.infer<typeof ArtDirectionFontMoodSchema>;

export const ArtDirectionFrameStyleSchema = z.enum([
  "clean-shadow",
  "hairline",
  "editorial-border",
  "floating-glass",
]);
export type ArtDirectionFrameStyle = z.infer<typeof ArtDirectionFrameStyleSchema>;

export const ArtDirectionSchema = z.object({
  styleName: z.string().min(1).default("Atelier Editorial"),
  rationale: z.string().default(""),
  surfaceStyle: ArtDirectionSurfaceSchema.default("atelier-canvas"),
  canvasBg: z.string().default("#F8F5EF"),
  secondaryBg: z.string().default("#EFE8DC"),
  inkColor: z.string().default("#16131D"),
  mutedInkColor: z.string().default("#574E63"),
  accentColor: z.string().default("#E63956"),
  highlightColor: z.string().default("#F5C451"),
  cardBg: z.string().default("#FFFFFF"),
  fontMood: ArtDirectionFontMoodSchema.default("modern"),
  cornerRadius: z.number().min(8).max(48).default(28),
  frameStyle: ArtDirectionFrameStyleSchema.default("clean-shadow"),
});
export type ArtDirection = z.infer<typeof ArtDirectionSchema>;

export const SourceKindSchema = z.enum([
  "web",
  "tiktok",
  "instagram",
  "local_video",
  "local_photo",
  "local_music",
]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const SourceItemSchema = z.object({
  id: z.string().min(1),
  kind: SourceKindSchema,
  title: z.string().min(1),
  url: z.string().optional(),
  localPath: z.string().optional(), // Relative to workspace/, served at /workspace-files/<localPath>
  description: z.string().optional(),
  priceLabel: z.string().optional(),
  images: z.array(z.string()).default([]),
  transcriptOrCopy: z.string().optional(),
  createdAt: z.string(),
});
export type SourceItem = z.infer<typeof SourceItemSchema>;

export const BrandProfileSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  tagline: z.string().default(""),
  niche: z.string().default(""),
  audience: z.string().default(""),
  tone: z.string().default("Cercano, alegre, claro y persuasivo"),
  guardrails: z.string().default(""),
  websiteUrl: z.string().default(""),
  instagramHandle: z.string().default(""),
  tiktokHandle: z.string().default(""),
  whatsappNumber: z.string().default(""),
  freeShippingNote: z.string().default(""),
  accentColor: z.string().default("#FF3B6B"),
  highlightColor: z.string().default("#FFE600"),
  defaultBackground: BackgroundThemeSchema.default("studio-paper"),
  artDirection: ArtDirectionSchema.optional(),
  defaultVoiceProvider: z.enum(["gemini", "voicestudio"]).default("gemini"),
  defaultVoiceName: z.string().default("Zephyr"),
  voiceLanguage: z.string().default("es-CO"),
  enabledSources: z
    .array(z.enum(["web", "local", "tiktok", "instagram"]))
    .default(["web", "local"]),
  onboarded: z.boolean().default(false),
  sources: z.array(SourceItemSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BrandProfile = z.infer<typeof BrandProfileSchema>;

export const CaptionTokenSchema = z.object({
  text: z.string(),
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  timestampMs: z.number().nullable(),
  confidence: z.number().nullable(),
});
export type CaptionToken = z.infer<typeof CaptionTokenSchema>;

export const ReelBeatSchema = z.discriminatedUnion("layout", [
  z.object({
    atSeconds: z.number().nonnegative(),
    layout: z.literal("hook"),
    eyebrow: z.string(),
    headline: z.string(),
    imageSrc: z.string().optional(),
  }),
  z.object({
    atSeconds: z.number().nonnegative(),
    layout: z.literal("versus"),
    eyebrow: z.string(),
    badTitle: z.string(),
    badSub: z.string(),
    goodTitle: z.string(),
    goodSub: z.string(),
    imageSrc: z.string().optional(),
  }),
  z.object({
    atSeconds: z.number().nonnegative(),
    layout: z.literal("spotlight"),
    badge: z.string(),
    headline: z.string(),
    priceLabel: z.string().optional(),
    imageSrc: z.string(),
    tiltDeg: z.number().default(-3),
    zoomTo: z.number().default(1.14),
  }),
  z.object({
    atSeconds: z.number().nonnegative(),
    layout: z.literal("collage"),
    badge: z.string(),
    headline: z.string(),
    imageLeftSrc: z.string(),
    imageRightSrc: z.string(),
    sublabel: z.string().optional(),
  }),
  z.object({
    atSeconds: z.number().nonnegative(),
    layout: z.literal("loop_cta"),
    badge: z.string(),
    headline: z.string(),
    handle: z.string(),
    storeUrl: z.string(),
    imageSrc: z.string().optional(),
  }),
]);
export type ReelBeat = z.infer<typeof ReelBeatSchema>;

export const ReelRenderPropsSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  brandName: z.string().default("ReelForge"),
  fps: z.number().int().min(24).max(60).default(30),
  durationSeconds: z.number().min(6).max(45).default(14),
  backgroundTheme: BackgroundThemeSchema.default("studio-paper"),
  artDirection: ArtDirectionSchema.optional(),
  backgroundVideoSrc: z.string().optional(),
  accentColor: z.string().default("#FF3B6B"),
  highlightColor: z.string().default("#FFE600"),
  avatarImageUrl: z.string().optional(),
  voiceoverSrc: z.string().optional(),
  musicSrc: z.string().optional(),
  assetBaseUrl: z.string().optional(),
  showSafeZone: z.boolean().default(false),
  captions: z.array(CaptionTokenSchema).default([]),
  beats: z.array(ReelBeatSchema).min(2),
});
export type ReelRenderProps = z.infer<typeof ReelRenderPropsSchema>;

export const ReelProjectSchema = z.object({
  id: z.string().min(1),
  brandId: z.string().min(1),
  title: z.string().min(1),
  script: z.string().default(""),
  voiceStyle: z.string().default(""),
  voiceProvider: z.enum(["gemini", "voicestudio"]).default("gemini"),
  voiceName: z.string().default("Zephyr"),
  seoCaption: z.string().default(""),
  productionNotes: z.string().default(""),
  marketingAngle: MarketingAngleSchema.optional(),
  marketingRationale: z.string().optional(),
  renderProps: ReelRenderPropsSchema,
  lastRenderedMp4: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ReelProject = z.infer<typeof ReelProjectSchema>;

export const PostSlideSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["cover", "versus", "product", "value", "cta"]),
  eyebrow: z.string(),
  headline: z.string(),
  body: z.string().default(""),
  priceLabel: z.string().optional(),
  imageSrc: z.string().optional(),
  secondaryImageSrc: z.string().optional(),
  badTitle: z.string().optional(),
  badSub: z.string().optional(),
  goodTitle: z.string().optional(),
  goodSub: z.string().optional(),
});
export type PostSlide = z.infer<typeof PostSlideSchema>;

export const PostFormatSchema = z.enum(["4:5", "1:1"]);
export type PostFormat = z.infer<typeof PostFormatSchema>;

export const PostStillPropsSchema = z.object({
  id: z.string().min(1),
  brandName: z.string().default("ReelForge"),
  handle: z.string().default(""),
  storeUrl: z.string().default(""),
  format: PostFormatSchema.default("4:5"),
  backgroundTheme: BackgroundThemeSchema.default("studio-paper"),
  artDirection: ArtDirectionSchema.optional(),
  accentColor: z.string().default("#FF3B6B"),
  highlightColor: z.string().default("#FFE600"),
  slideIndex: z.number().int().nonnegative().default(0),
  totalSlides: z.number().int().positive().default(1),
  assetBaseUrl: z.string().optional(),
  slide: PostSlideSchema,
});
export type PostStillProps = z.infer<typeof PostStillPropsSchema>;

export const PostProjectSchema = z.object({
  id: z.string().min(1),
  brandId: z.string().min(1),
  sourceReelId: z.string().optional(),
  title: z.string().min(1),
  format: PostFormatSchema.default("4:5"),
  backgroundTheme: BackgroundThemeSchema.default("studio-paper"),
  artDirection: ArtDirectionSchema.optional(),
  accentColor: z.string().default("#FF3B6B"),
  highlightColor: z.string().default("#FFE600"),
  caption: z.string().default(""),
  marketingAngle: MarketingAngleSchema.optional(),
  marketingRationale: z.string().optional(),
  slides: z.array(PostSlideSchema).min(1),
  renderedPngs: z.array(z.string()).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PostProject = z.infer<typeof PostProjectSchema>;

// --- Story Arcs (9:16 Interactive Instagram / TikTok Stories) ---
export const StoryFrameKindSchema = z.enum([
  "hook-poll",
  "tension",
  "behind-scenes",
  "product-drop",
  "dm-cta",
]);
export type StoryFrameKind = z.infer<typeof StoryFrameKindSchema>;

export const StoryFrameSchema = z.object({
  id: z.string().min(1),
  kind: StoryFrameKindSchema,
  stepLabel: z.string(),
  headline: z.string(),
  body: z.string().default(""),
  stickerPrompt: z.string().optional(),
  pollOptionA: z.string().optional(),
  pollOptionB: z.string().optional(),
  ctaLabel: z.string().optional(),
  imageSrc: z.string().optional(),
  avatarImageSrc: z.string().optional(),
});
export type StoryFrame = z.infer<typeof StoryFrameSchema>;

export const StoryStillPropsSchema = z.object({
  id: z.string().min(1),
  brandName: z.string().default("ReelForge"),
  handle: z.string().default(""),
  storeUrl: z.string().default(""),
  artDirection: ArtDirectionSchema.optional(),
  accentColor: z.string().default("#E63956"),
  highlightColor: z.string().default("#F5C451"),
  frameIndex: z.number().int().nonnegative().default(0),
  totalFrames: z.number().int().positive().default(4),
  assetBaseUrl: z.string().optional(),
  frame: StoryFrameSchema,
});
export type StoryStillProps = z.infer<typeof StoryStillPropsSchema>;

export const StoryProjectSchema = z.object({
  id: z.string().min(1),
  brandId: z.string().min(1),
  title: z.string().min(1),
  marketingAngle: MarketingAngleSchema.default("curiosity-gap"),
  marketingRationale: z.string().default(""),
  artDirection: ArtDirectionSchema.optional(),
  frames: z.array(StoryFrameSchema).min(1).max(6),
  renderedPngs: z.array(z.string()).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StoryProject = z.infer<typeof StoryProjectSchema>;

// --- Lightweight 3D Studio (@remotion/three + optional sculta-3d .glb) ---
export const Scene3DPresetSchema = z.enum([
  "bottle-label",
  "gift-box",
  "floating-card",
  "pedestal-showcase",
  "custom-glb",
]);
export type Scene3DPreset = z.infer<typeof Scene3DPresetSchema>;

export const Scene3DPropsSchema = z.object({
  id: z.string().min(1),
  brandName: z.string().default("ReelForge"),
  handle: z.string().default(""),
  fps: z.number().int().min(24).max(60).default(30),
  durationSeconds: z.number().min(4).max(20).default(8),
  preset: Scene3DPresetSchema.default("bottle-label"),
  glbSrc: z.string().optional(),
  textureImageSrc: z.string().optional(),
  headline: z.string().default("Diseño 3D en movimiento"),
  sublabel: z.string().default(""),
  priceLabel: z.string().optional(),
  cameraMotion: z.enum(["orbit-360", "hero-sweep", "float-tilt"]).default("orbit-360"),
  lightingMood: z.enum(["studio-soft", "dramatic-rim", "warm-sunset"]).default("studio-soft"),
  artDirection: ArtDirectionSchema.optional(),
  assetBaseUrl: z.string().optional(),
});
export type Scene3DProps = z.infer<typeof Scene3DPropsSchema>;

export const Scene3DProjectSchema = z.object({
  id: z.string().min(1),
  brandId: z.string().min(1),
  title: z.string().min(1),
  scultaPrompt: z.string().default(""),
  scultaPipeCode: z.string().default(""),
  renderProps: Scene3DPropsSchema,
  lastRenderedMp4: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Scene3DProject = z.infer<typeof Scene3DProjectSchema>;

// --- Persistent Brand Avatars (2D + Stylized 3D / Custom .glb) ---
export const Avatar3DConfigSchema = z.object({
  skinColor: z.string().default("#F2C4A2"),
  hairColor: z.string().default("#2A1E1B"),
  outfitColor: z.string().default("#E63956"),
  accentColor: z.string().default("#F5C451"),
  accessory: z.enum(["none", "glasses", "cap", "headphones", "crown"]).default("glasses"),
  customGlbUrl: z.string().optional(),
});
export type Avatar3DConfig = z.infer<typeof Avatar3DConfigSchema>;

export const BrandAvatarSchema = z.object({
  id: z.string().min(1),
  brandId: z.string().min(1),
  name: z.string().min(1),
  role: z.string().default("Presentador de marca"),
  visualPrompt: z.string().default(""),
  referenceImageUrl: z.string().default(""),
  avatar3d: Avatar3DConfigSchema.optional(),
  voiceName: z.string().default("Zephyr"),
  voiceStyle: z.string().default(""),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BrandAvatar = z.infer<typeof BrandAvatarSchema>;

// --- 3D Video-Stories / Storyboard with Shot Routing (AI Motion Studio + BYOK AI Video) ---
export const StoryShotEngineSchema = z.enum(["avatar-3d", "product-3d", "motion-title", "ai-video"]);
export type StoryShotEngine = z.infer<typeof StoryShotEngineSchema>;

export const AiVideoQualitySchema = z.enum(["360p", "720p", "1080p", "4k"]);
export type AiVideoQuality = z.infer<typeof AiVideoQualitySchema>;

export const AvatarEmotionSchema = z.enum([
  "happy",
  "excited",
  "surprised",
  "thinking",
  "confident",
]);
export type AvatarEmotion = z.infer<typeof AvatarEmotionSchema>;

export const StoryCameraMoveSchema = z.enum([
  "close-up",
  "orbit",
  "dolly-in",
  "wide-stage",
  "hero-sweep",
]);
export type StoryCameraMove = z.infer<typeof StoryCameraMoveSchema>;

export const StoryProp3DSchema = z.enum([
  "none",
  "bottle",
  "gift-box",
  "floating-card",
  "sculta-glb",
]);
export type StoryProp3D = z.infer<typeof StoryProp3DSchema>;

export const StoryFilmShotSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  engine: StoryShotEngineSchema.default("avatar-3d"),
  durationSeconds: z.number().min(2).max(12).default(4),
  dialogue: z.string().default(""),
  onScreenHeadline: z.string().default(""),
  eyebrow: z.string().default(""),
  emotion: AvatarEmotionSchema.default("confident"),
  cameraMove: StoryCameraMoveSchema.default("dolly-in"),
  prop3d: StoryProp3DSchema.default("gift-box"),
  scultaPipeCode: z.string().default(""),
  glbSrc: z.string().optional(),
  textureImageSrc: z.string().optional(),
  aiVideoPrompt: z.string().default(""),
  aiVideoQuality: AiVideoQualitySchema.default("720p"),
  aiVideoSrc: z.string().optional(),
  aiVideoFirstFrameSrc: z.string().optional(),
  aiVideoLastFrameSrc: z.string().optional(),
  aiVideoMuted: z.boolean().default(true),
});
export type StoryFilmShot = z.infer<typeof StoryFilmShotSchema>;

export const StoryFilmAspectSchema = z.enum(["9:16", "16:9"]);
export type StoryFilmAspect = z.infer<typeof StoryFilmAspectSchema>;

export const StoryFilmRenderPropsSchema = z.object({
  id: z.string().min(1),
  brandName: z.string().default("ReelForge"),
  handle: z.string().default(""),
  aspectRatio: StoryFilmAspectSchema.default("9:16"),
  fps: z.number().int().min(24).max(60).default(30),
  durationSeconds: z.number().min(6).max(60).default(16),
  artDirection: ArtDirectionSchema.optional(),
  avatar3d: Avatar3DConfigSchema.optional(),
  avatarName: z.string().default("Presentador"),
  shots: z.array(StoryFilmShotSchema).min(1).max(8),
  captions: z.array(CaptionTokenSchema).default([]),
  voiceoverSrc: z.string().optional(),
  musicSrc: z.string().optional(),
  assetBaseUrl: z.string().optional(),
});
export type StoryFilmRenderProps = z.infer<typeof StoryFilmRenderPropsSchema>;

export const StoryFilmProjectSchema = z.object({
  id: z.string().min(1),
  brandId: z.string().min(1),
  title: z.string().min(1),
  premise: z.string().default(""),
  aspectRatio: StoryFilmAspectSchema.default("9:16"),
  marketingAngle: MarketingAngleSchema.default("curiosity-gap"),
  marketingRationale: z.string().default(""),
  avatarId: z.string().optional(),
  fullScript: z.string().default(""),
  voiceProvider: z.enum(["gemini", "voicestudio"]).default("gemini"),
  voiceName: z.string().default("Zephyr"),
  voiceStyle: z.string().default(""),
  seoCaption: z.string().default(""),
  renderProps: StoryFilmRenderPropsSchema,
  lastRenderedMp4: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StoryFilmProject = z.infer<typeof StoryFilmProjectSchema>;

export interface SetupStatus {
  nodeVersion: string;
  platform: string;
  arch: string;
  remotionBrowserReady: boolean;
  scultaInstalled: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  geminiTtsModel: string;
  monidConfigured: boolean;
  voiceStudioInstalled: boolean;
  voiceStudioRunning: boolean;
  voiceStudioUrl: string;
}
