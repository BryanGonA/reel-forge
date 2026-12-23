import type {
  AiVideoQuality,
  ArtDirection,
  BackgroundTheme,
  BrandAvatar,
  BrandProfile,
  MarketingAngle,
  PostFormat,
  PostProject,
  ReelProject,
  SetupStatus,
  SourceItem,
  StoryFilmAspect,
  StoryFilmProject,
  StoryProject,
  VisualAsset,
  VisualAssetAspect,
  VisualStylePreset,
} from "../shared/types.ts";

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-ReelForge-Client": "1",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json()) as T & { error?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.error || data.message || `HTTP ${res.status}`);
  }
  return data;
}

export interface MarketingAdvice {
  angleLabel: string;
  whyItWorks: string;
  recommendedHook: string;
  storyTip: string;
  avoidMistake: string;
  usedAi: boolean;
}

export interface RenderJob {
  id: string;
  kind: "reel" | "post" | "story" | "storyfilm";
  projectId: string;
  status: "queued" | "bundling" | "rendering" | "done" | "error";
  progress: number;
  outputs: string[];
  error?: string;
}

export const api = {
  getSetupStatus: () => apiJson<SetupStatus>("/api/setup/status"),

  saveSetupKeys: (payload: {
    geminiApiKey?: string;
    monidApiKey?: string;
    voiceStudioUrl?: string;
    testConnection?: boolean;
  }) =>
    apiJson<{ ok: boolean; status: SetupStatus; message?: string }>("/api/setup/keys", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  bootstrapBrowser: () =>
    apiJson<{ ok: boolean; output: string; status: SetupStatus }>(
      "/api/setup/bootstrap-browser",
      { method: "POST" },
    ),

  installVoiceStudio: () =>
    apiJson<{ ok: boolean; message: string; status: SetupStatus }>(
      "/api/setup/install-voicestudio",
      { method: "POST" },
    ),

  listBrands: () => apiJson<{ brands: BrandProfile[] }>("/api/brands"),

  createBrand: (payload: Partial<BrandProfile>) =>
    apiJson<{ brand: BrandProfile }>("/api/brands", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateBrand: (brandId: string, patch: Partial<BrandProfile>) =>
    apiJson<{ brand: BrandProfile }>(`/api/brands/${encodeURIComponent(brandId)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),

  ingestWeb: (url: string, brandId?: string) =>
    apiJson<{ source: SourceItem }>("/api/ingest/web", {
      method: "POST",
      body: JSON.stringify({ url, brandId }),
    }),

  ingestSocial: (payload: {
    platform: "tiktok" | "instagram";
    url?: string;
    notesOrCaption?: string;
    brandId?: string;
  }) =>
    apiJson<{ source: SourceItem }>("/api/ingest/social", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  uploadLocalFile: async (params: {
    file: File;
    category: "videos" | "photos" | "music" | "models" | "avatars";
    brandId?: string;
    brandSlug?: string;
  }): Promise<{ source?: SourceItem; publicUrl: string; relativePath?: string }> => {
    const qs = new URLSearchParams({
      category: params.category,
      filename: params.file.name,
      ...(params.brandId ? { brandId: params.brandId } : {}),
      ...(params.brandSlug ? { brandSlug: params.brandSlug } : {}),
    });
    const res = await fetch(`/api/ingest/upload?${qs.toString()}`, {
      method: "POST",
      headers: {
        "X-ReelForge-Client": "1",
      },
      body: params.file,
    });
    const data = (await res.json()) as {
      source?: SourceItem;
      publicUrl: string;
      relativePath?: string;
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
    return data;
  },

  onboardingChat: (payload: {
    brandName: string;
    websiteUrl?: string;
    enabledSources: Array<"web" | "local" | "tiktok" | "instagram">;
    ingestedSources: SourceItem[];
    messages: Array<{ role: "user" | "assistant"; content: string }>;
  }) =>
    apiJson<{
      assistantMessage: string;
      readyToFinish: boolean;
      suggestedProfile?: Partial<BrandProfile>;
      initialIdeas?: Array<{ title: string; hook: string; format: "reel" | "carousel" | "post" }>;
    }>("/api/onboarding/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- AI Enhancers & Creative Director ---
  enhanceContent: (payload: {
    brandId: string;
    mode: "prompt" | "script" | "caption" | "slide";
    inputText: string;
    slideContext?: { eyebrow: string; headline: string; body: string; role: string };
  }) =>
    apiJson<{
      improvedText: string;
      notes: string;
      usedAi: boolean;
      slideFields?: { eyebrow: string; headline: string; body: string };
    }>("/api/ai/enhance", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  redesignArtDirection: (payload: {
    brandId: string;
    kind: "reel" | "post" | "story" | "storyfilm";
    projectId: string;
    instruction?: string;
  }) =>
    apiJson<{
      artDirection: ArtDirection;
      reel?: ReelProject;
      post?: PostProject;
      story?: StoryProject;
      storyFilm?: StoryFilmProject;
    }>("/api/ai/redesign", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- Marketing Psychology & Express Batch Factory ---
  getMarketingAdvice: (payload: {
    brandId: string;
    topic: string;
    angle: MarketingAngle;
  }) =>
    apiJson<{ advice: MarketingAdvice }>("/api/marketing/advice", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateExpressPack: (payload: {
    brandId: string;
    topic: string;
    angle: MarketingAngle;
    avatarId?: string;
  }) =>
    apiJson<{
      reel: ReelProject;
      post: PostProject;
      story: StoryProject;
      advice: MarketingAdvice;
    }>("/api/factory/pack", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- Reels ---
  listReels: (brandId: string) =>
    apiJson<{ reels: ReelProject[] }>(`/api/reels?brandId=${encodeURIComponent(brandId)}`),

  generateReel: (payload: {
    brandId: string;
    topic: string;
    backgroundTheme?: BackgroundTheme;
    marketingAngle?: MarketingAngle;
    avatarId?: string;
  }) =>
    apiJson<{ reel: ReelProject }>("/api/reels/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateReel: (reelId: string, patch: Partial<ReelProject>) =>
    apiJson<{ reel: ReelProject }>(`/api/reels/${encodeURIComponent(reelId)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),

  synthesizeReelVoice: (
    reelId: string,
    payload: {
      provider: "gemini" | "voicestudio";
      voiceName: string;
      voiceStyle: string;
      script: string;
    },
  ) =>
    apiJson<{ reel: ReelProject; durationSeconds: number }>(
      `/api/reels/${encodeURIComponent(reelId)}/voice`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  startReelRender: (reelId: string) =>
    apiJson<{ job: RenderJob }>(`/api/reels/${encodeURIComponent(reelId)}/render`, {
      method: "POST",
    }),

  convertReelToPost: (
    reelId: string,
    payload: { format: PostFormat; singleSlideOnly?: boolean },
  ) =>
    apiJson<{ post: PostProject }>(`/api/reels/${encodeURIComponent(reelId)}/to-post`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- Posts & Carousels ---
  listPosts: (brandId: string) =>
    apiJson<{ posts: PostProject[] }>(`/api/posts?brandId=${encodeURIComponent(brandId)}`),

  generatePost: (payload: {
    brandId: string;
    topic: string;
    format: PostFormat;
    slideCount: number;
    backgroundTheme?: BackgroundTheme;
    marketingAngle?: MarketingAngle;
  }) =>
    apiJson<{ post: PostProject }>("/api/posts/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updatePost: (postId: string, patch: Partial<PostProject>) =>
    apiJson<{ post: PostProject }>(`/api/posts/${encodeURIComponent(postId)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),

  startPostRender: (postId: string) =>
    apiJson<{ job: RenderJob }>(`/api/posts/${encodeURIComponent(postId)}/render`, {
      method: "POST",
    }),

  // --- Story Arcs ---
  listStories: (brandId: string) =>
    apiJson<{ stories: StoryProject[] }>(`/api/stories?brandId=${encodeURIComponent(brandId)}`),

  generateStory: (payload: {
    brandId: string;
    topic: string;
    angle: MarketingAngle;
    avatarId?: string;
  }) =>
    apiJson<{ story: StoryProject }>("/api/stories/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateStory: (storyId: string, patch: Partial<StoryProject>) =>
    apiJson<{ story: StoryProject }>(`/api/stories/${encodeURIComponent(storyId)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),

  startStoryRender: (storyId: string) =>
    apiJson<{ job: RenderJob }>(`/api/stories/${encodeURIComponent(storyId)}/render`, {
      method: "POST",
    }),

  // --- Higgsfield-Style AI Visual Studio (2D/3D Renders + Cinema Video) ---
  listVisualAssets: (brandId: string) =>
    apiJson<{ visuals: VisualAsset[] }>(`/api/visuals?brandId=${encodeURIComponent(brandId)}`),

  generateVisualImage: (payload: {
    brandId: string;
    prompt: string;
    stylePreset: VisualStylePreset;
    aspectRatio: VisualAssetAspect;
    transparentBackground?: boolean;
    referenceImageUrls?: string[];
    addToBrandPhotos?: boolean;
  }) =>
    apiJson<{ ok: boolean; message: string; asset: VisualAsset }>("/api/visuals/generate-image", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateVisualVideo: (payload: {
    brandId: string;
    prompt: string;
    aspectRatio: StoryFilmAspect;
    quality: AiVideoQuality;
    durationSeconds: number;
    firstFrameUrl?: string;
    lastFrameUrl?: string;
  }) =>
    apiJson<{ ok: boolean; message: string; asset: VisualAsset }>("/api/visuals/generate-video", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteVisualAsset: (assetId: string) =>
    apiJson<{ ok: boolean }>(`/api/visuals/${encodeURIComponent(assetId)}`, {
      method: "DELETE",
    }),

  // --- Video-Stories (Storyboard + Shot Routing + AI Visuals / Video) ---
  listStoryFilms: (brandId: string) =>
    apiJson<{ storyFilms: StoryFilmProject[] }>(
      `/api/story-films?brandId=${encodeURIComponent(brandId)}`,
    ),

  generateStoryFilm: (payload: {
    brandId: string;
    premise: string;
    aspectRatio: StoryFilmAspect;
    angle: MarketingAngle;
    avatarId?: string;
  }) =>
    apiJson<{ storyFilm: StoryFilmProject }>("/api/story-films/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateStoryFilm: (filmId: string, patch: Partial<StoryFilmProject>) =>
    apiJson<{ storyFilm: StoryFilmProject }>(
      `/api/story-films/${encodeURIComponent(filmId)}`,
      { method: "PUT", body: JSON.stringify(patch) },
    ),

  synthesizeStoryFilmVoice: (
    filmId: string,
    payload: {
      provider: "gemini" | "voicestudio";
      voiceName: string;
      voiceStyle: string;
      script: string;
    },
  ) =>
    apiJson<{ storyFilm: StoryFilmProject; durationSeconds: number }>(
      `/api/story-films/${encodeURIComponent(filmId)}/voice`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  generateShotImage: (
    filmId: string,
    payload: {
      shotId: string;
      prompt: string;
      stylePreset: VisualStylePreset;
      referenceImageUrls?: string[];
    },
  ) =>
    apiJson<{ ok: boolean; message: string; storyFilm: StoryFilmProject }>(
      `/api/story-films/${encodeURIComponent(filmId)}/generate-shot-image`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  generateShotVideo: (
    filmId: string,
    payload: {
      shotId: string;
      prompt: string;
      quality: AiVideoQuality;
      durationSeconds: number;
      firstFrameUrl?: string;
      lastFrameUrl?: string;
    },
  ) =>
    apiJson<{
      ok: boolean;
      message: string;
      estimatedUsd: number;
      storyFilm: StoryFilmProject;
    }>(`/api/story-films/${encodeURIComponent(filmId)}/generate-shot-video`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  startStoryFilmRender: (filmId: string) =>
    apiJson<{ job: RenderJob }>(
      `/api/story-films/${encodeURIComponent(filmId)}/render`,
      { method: "POST" },
    ),

  // --- Persistent Brand Avatars ---
  listAvatars: (brandId: string) =>
    apiJson<{ avatars: BrandAvatar[] }>(`/api/avatars?brandId=${encodeURIComponent(brandId)}`),

  createAvatar: (payload: {
    brandId: string;
    name: string;
    role?: string;
    visualPrompt?: string;
    referenceImageUrl?: string;
    voiceName?: string;
    voiceStyle?: string;
  }) =>
    apiJson<{ avatar: BrandAvatar }>("/api/avatars", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateAvatar: (avatarId: string, patch: Partial<BrandAvatar>) =>
    apiJson<{ avatar: BrandAvatar }>(`/api/avatars/${encodeURIComponent(avatarId)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),

  generateAvatarImage: (avatarId: string) =>
    apiJson<{ ok: boolean; message: string; avatar: BrandAvatar }>(
      `/api/avatars/${encodeURIComponent(avatarId)}/generate-image`,
      { method: "POST" },
    ),

  deleteAvatar: (avatarId: string) =>
    apiJson<{ ok: boolean }>(`/api/avatars/${encodeURIComponent(avatarId)}`, {
      method: "DELETE",
    }),

  getJob: (jobId: string) =>
    apiJson<{ job: RenderJob }>(`/api/jobs/${encodeURIComponent(jobId)}`),
};
