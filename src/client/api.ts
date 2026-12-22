import type {
  ArtDirection,
  BackgroundTheme,
  BrandProfile,
  PostFormat,
  PostProject,
  ReelProject,
  SetupStatus,
  SourceItem,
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
    category: "videos" | "photos" | "music";
    brandId?: string;
    brandSlug?: string;
  }): Promise<{ source: SourceItem; publicUrl: string }> => {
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
    const data = (await res.json()) as { source: SourceItem; publicUrl: string; error?: string };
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

  listReels: (brandId: string) =>
    apiJson<{ reels: ReelProject[] }>(`/api/reels?brandId=${encodeURIComponent(brandId)}`),

  generateReel: (payload: {
    brandId: string;
    topic: string;
    backgroundTheme?: BackgroundTheme;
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

  listPosts: (brandId: string) =>
    apiJson<{ posts: PostProject[] }>(`/api/posts?brandId=${encodeURIComponent(brandId)}`),

  generatePost: (payload: {
    brandId: string;
    topic: string;
    format: PostFormat;
    slideCount: number;
    backgroundTheme?: BackgroundTheme;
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
    kind: "reel" | "post";
    projectId: string;
    instruction?: string;
  }) =>
    apiJson<{ artDirection: ArtDirection; reel?: ReelProject; post?: PostProject }>(
      "/api/ai/redesign",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  getJob: (jobId: string) =>
    apiJson<{ job: RenderJob }>(`/api/jobs/${encodeURIComponent(jobId)}`),
};

export interface RenderJob {
  id: string;
  kind: "reel" | "post";
  projectId: string;
  status: "queued" | "bundling" | "rendering" | "done" | "error";
  progress: number;
  outputs: string[];
  error?: string;
}
