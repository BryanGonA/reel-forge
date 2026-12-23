import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AiVideoQualitySchema,
  BackgroundThemeSchema,
  BrandAvatarSchema,
  BrandProfileSchema,
  MarketingAngleSchema,
  PostFormatSchema,
  PostProjectSchema,
  ReelProjectSchema,
  StoryFilmAspectSchema,
  StoryFilmProjectSchema,
  StoryProjectSchema,
  VisualAssetAspectSchema,
  VisualStylePresetSchema,
} from "../shared/types.ts";
import { mapSurfaceToLegacyTheme } from "../shared/art-direction.ts";
import {
  designArtDirectionWithAI,
  enhanceUserContentWithAI,
  type EnhanceMode,
} from "./services/ai-director.ts";
import { generateBrandAvatarImage } from "./services/avatar-studio.ts";
import {
  generateExpressContentPack,
  generateMarketingAdvice,
  generateStoryArcProject,
} from "./services/marketing-studio.ts";
import { generateVisualImageWithAI } from "./services/ai-visual-studio.ts";
import { generateStoryFilmProject } from "./services/story-film-director.ts";
import { generateAiVideoClip } from "./services/ai-video-generator.ts";
import { runBrandOnboardingTurn, type OnboardingMessage } from "./services/onboarding-agent.ts";
import { RenderRunner } from "./services/render-runner.ts";
import {
  convertReelToPostProject,
  generatePostFromResource,
  generateViralReelProject,
} from "./services/script-writer.ts";
import { SetupManager } from "./services/setup-manager.ts";
import { ingestSocialReference } from "./services/social-ingestor.ts";
import { synthesizeVoiceAndCaptions } from "./services/voice-engine.ts";
import { ingestWebUrl } from "./services/web-ingestor.ts";
import { slugifyName, WorkspaceStore } from "./storage/workspace-store.ts";

const MAX_JSON_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_UPLOAD_BYTES = 120 * 1024 * 1024; // 120 MB for local video clips

const ALLOWED_UPLOAD_EXTENSIONS: Record<
  "videos" | "photos" | "music" | "models" | "avatars",
  Set<string>
> = {
  videos: new Set([".mp4", ".mov", ".webm", ".m4v"]),
  photos: new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]),
  music: new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg"]),
  models: new Set([".glb"]),
  avatars: new Set([".jpg", ".jpeg", ".png", ".webp"]),
};

// Strictly safe media, 3D binary, & caption MIME map for /workspace-files/ (never .html, .svg, or .js)
const SAFE_WORKSPACE_MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".m4v": "video/x-m4v",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".glb": "model/gltf-binary",
  ".txt": "text/plain; charset=utf-8",
};

const APP_MIME_TYPES: Record<string, string> = {
  ...SAFE_WORKSPACE_MIME_TYPES,
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

class PayloadTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`Request exceeds maximum size (${maxBytes} bytes).`);
    this.name = "PayloadTooLargeError";
  }
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function isAllowedLoopbackHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const clean = hostHeader.trim().toLowerCase();
  if (/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(clean)) {
    return true;
  }
  if (/^\[::1\](:\d{1,5})?$/.test(clean)) {
    return true;
  }
  return false;
}

function isAllowedLoopbackOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return true;
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "[::1]" || host === "::1";
  } catch {
    return false;
  }
}

async function readBodyBuffer(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.byteLength;
    if (total > maxBytes) {
      throw new PayloadTooLargeError(maxBytes);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const buf = await readBodyBuffer(req, MAX_JSON_BYTES);
  if (buf.byteLength === 0) return {} as T;
  return JSON.parse(buf.toString("utf8")) as T;
}

function serveStaticFileWithRange(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  options: {
    mimeMap: Record<string, string>;
    strictAllowlist?: boolean;
    sandboxCsp?: boolean;
  },
): void {
  if (!existsSync(filePath)) {
    sendJson(res, 404, { error: "File not found" });
    return;
  }

  const stat = statSync(filePath);
  if (!stat.isFile()) {
    sendJson(res, 404, { error: "Not a file" });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mappedMime = options.mimeMap[ext];
  if (options.strictAllowlist && !mappedMime) {
    sendJson(res, 403, { error: "File type is not allowed for workspace serving." });
    return;
  }

  const contentType = mappedMime || "application/octet-stream";
  const baseHeaders: Record<string, string | number> = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  };
  if (options.sandboxCsp) {
    baseHeaders["Content-Security-Policy"] = "default-src 'none'; sandbox";
  }

  const pipeStream = (stream: ReturnType<typeof createReadStream>) => {
    stream.on("error", () => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: "Failed to read file stream." });
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  };

  const range = req.headers.range;
  if (range && stat.size > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (match && (match[1] !== "" || match[2] !== "")) {
      let start: number;
      let end: number;
      if (match[1] === "" && match[2] !== "") {
        // Suffix byte range (e.g. bytes=-500)
        const suffixLength = Number(match[2]);
        start = Math.max(0, stat.size - suffixLength);
        end = stat.size - 1;
      } else {
        start = Number(match[1]);
        end = match[2] !== "" ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      }

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        res.end();
        return;
      }

      res.writeHead(206, {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": end - start + 1,
      });
      pipeStream(createReadStream(filePath, { start, end }));
      return;
    }
  }

  res.writeHead(200, {
    ...baseHeaders,
    "Content-Length": stat.size,
  });
  pipeStream(createReadStream(filePath));
}

export function createReelForgeServer(options?: {
  projectRoot?: string;
  port?: number;
}) {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(options?.projectRoot ?? path.resolve(currentDir, "../.."));
  const port = options?.port ?? Number(process.env.REEL_FORGE_API_PORT || 3001);

  const setup = new SetupManager(projectRoot);
  const store = new WorkspaceStore(path.join(projectRoot, "workspace"));
  store.seedDefaultExampleIfEmpty();
  const renderer = new RenderRunner(projectRoot, store, `http://127.0.0.1:${port}`);

  const server = http.createServer(async (req, res) => {
    try {
      // 1. Block DNS rebinding via strict loopback Host header allowlist
      if (!isAllowedLoopbackHost(req.headers.host)) {
        sendJson(res, 403, { error: "Forbidden host header." });
        return;
      }

      const method = req.method || "GET";
      const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
      const pathname = url.pathname;

      // 2. Enforce Origin, Sec-Fetch-Site, and CSRF header checks on /api/*
      if (pathname.startsWith("/api/")) {
        const secFetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
        if (
          secFetchSite &&
          secFetchSite !== "same-origin" &&
          secFetchSite !== "same-site" &&
          secFetchSite !== "none"
        ) {
          sendJson(res, 403, { error: "Cross-site API request blocked." });
          return;
        }

        const originHeader =
          typeof req.headers.origin === "string" ? req.headers.origin : undefined;
        if (!isAllowedLoopbackOrigin(originHeader)) {
          sendJson(res, 403, { error: "Cross-origin API request blocked." });
          return;
        }

        const isMutating =
          method === "POST" || method === "PUT" || method === "DELETE" || method === "PATCH";
        if (isMutating) {
          const hasClientHeader = req.headers["x-reelforge-client"] === "1";
          const contentType = String(req.headers["content-type"] || "").toLowerCase();
          const isJson = contentType.includes("application/json");

          if (pathname === "/api/ingest/upload") {
            if (!hasClientHeader) {
              sendJson(res, 403, { error: "Missing required X-ReelForge-Client header." });
              return;
            }
          } else if (!hasClientHeader && !isJson) {
            sendJson(res, 415, {
              error: "Mutating API requests require application/json or X-ReelForge-Client header.",
            });
            return;
          }
        }
      }

      // Serve workspace files (uploads, audio, rendered MP4s & PNGs) with symlink & MIME protection
      if (pathname.startsWith("/workspace-files/") && method === "GET") {
        let rel: string;
        try {
          rel = decodeURIComponent(pathname.slice("/workspace-files/".length));
        } catch {
          sendJson(res, 400, { error: "Malformed file path encoding." });
          return;
        }
        let safePath: string;
        try {
          safePath = store.resolveSafePublicFilePath(rel);
        } catch {
          sendJson(res, 403, { error: "Access to this workspace path is forbidden." });
          return;
        }
        serveStaticFileWithRange(req, res, safePath, {
          mimeMap: SAFE_WORKSPACE_MIME_TYPES,
          strictAllowlist: true,
          sandboxCsp: true,
        });
        return;
      }

      if (pathname === "/api/health" && method === "GET") {
        sendJson(res, 200, { ok: true, service: "reel-forge" });
        return;
      }

      // --- Setup & 1-Click Extras ---
      if (pathname === "/api/setup/status" && method === "GET") {
        sendJson(res, 200, await setup.getStatus());
        return;
      }

      if (pathname === "/api/setup/keys" && method === "POST") {
        const body = await readJsonBody<{
          geminiApiKey?: string;
          monidApiKey?: string;
          voiceStudioUrl?: string;
          testConnection?: boolean;
        }>(req);

        if (body.voiceStudioUrl?.trim()) {
          try {
            setup.assertLocalVoiceStudioUrl(body.voiceStudioUrl);
          } catch (err) {
            sendJson(res, 400, {
              ok: false,
              message: err instanceof Error ? err.message : "Invalid VoiceStudio URL.",
            });
            return;
          }
        }

        if (body.testConnection && body.geminiApiKey?.trim()) {
          const check = await setup.testGeminiConnection(body.geminiApiKey);
          if (!check.ok) {
            sendJson(res, 400, check);
            return;
          }
        }

        setup.saveEnvUpdates({
          GEMINI_API_KEY: body.geminiApiKey,
          MONID_API_KEY: body.monidApiKey,
          VOICESTUDIO_URL: body.voiceStudioUrl,
        });

        sendJson(res, 200, { ok: true, status: await setup.getStatus() });
        return;
      }

      if (pathname === "/api/setup/bootstrap-browser" && method === "POST") {
        const result = await setup.bootstrapRemotionBrowser();
        sendJson(res, 200, { ...result, status: await setup.getStatus() });
        return;
      }

      if (pathname === "/api/setup/install-voicestudio" && method === "POST") {
        const result = setup.getVoiceStudioInstallGuide();
        sendJson(res, 200, { ...result, status: await setup.getStatus() });
        return;
      }

      // --- Brands & Onboarding ---
      if (pathname === "/api/brands" && method === "GET") {
        sendJson(res, 200, { brands: store.listBrands() });
        return;
      }

      if (pathname === "/api/brands" && method === "POST") {
        const body = await readJsonBody<Record<string, unknown>>(req);
        const now = new Date().toISOString();
        const name =
          typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Mi Marca";
        const id =
          typeof body.id === "string" && body.id.trim()
            ? body.id.trim()
            : `brand-${slugifyName(name)}-${crypto.randomUUID().slice(0, 6)}`;
        const brand = store.saveBrand(
          BrandProfileSchema.parse({
            ...body,
            id,
            name,
            slug: slugifyName(name),
            createdAt: typeof body.createdAt === "string" ? body.createdAt : now,
            updatedAt: now,
          }),
        );
        sendJson(res, 201, { brand });
        return;
      }

      const brandMatch = /^\/api\/brands\/([a-zA-Z0-9_-]+)$/.exec(pathname);
      if (brandMatch?.[1]) {
        const brandId = brandMatch[1];
        if (method === "GET") {
          const brand = store.getBrand(brandId);
          if (!brand) return sendJson(res, 404, { error: "Brand not found" });
          sendJson(res, 200, { brand });
          return;
        }
        if (method === "PUT") {
          const existing = store.getBrand(brandId);
          if (!existing) return sendJson(res, 404, { error: "Brand not found" });
          const patch = await readJsonBody<Record<string, unknown>>(req);
          const updated = store.saveBrand({ ...existing, ...patch, id: brandId } as never);
          sendJson(res, 200, { brand: updated });
          return;
        }
        if (method === "DELETE") {
          store.deleteBrand(brandId);
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      // --- Source Ingestion (Web, TikTok, Instagram, Local Upload) ---
      if (pathname === "/api/ingest/web" && method === "POST") {
        const body = await readJsonBody<{ url?: string; brandId?: string }>(req);
        if (!body.url?.trim()) {
          return sendJson(res, 400, { error: "URL is required." });
        }
        const source = await ingestWebUrl(body.url);
        if (body.brandId) {
          const brand = store.getBrand(body.brandId);
          if (brand) {
            store.saveBrand({ ...brand, sources: [source, ...brand.sources] });
          }
        }
        sendJson(res, 200, { source });
        return;
      }

      if (pathname === "/api/ingest/social" && method === "POST") {
        const body = await readJsonBody<{
          platform?: "tiktok" | "instagram";
          url?: string;
          notesOrCaption?: string;
          brandId?: string;
        }>(req);
        if (body.platform !== "tiktok" && body.platform !== "instagram") {
          return sendJson(res, 400, { error: "platform must be tiktok or instagram" });
        }
        const source = await ingestSocialReference({
          platform: body.platform,
          url: body.url,
          notesOrCaption: body.notesOrCaption,
        });
        if (body.brandId) {
          const brand = store.getBrand(body.brandId);
          if (brand) {
            store.saveBrand({ ...brand, sources: [source, ...brand.sources] });
          }
        }
        sendJson(res, 200, { source });
        return;
      }

      if (pathname === "/api/ingest/upload" && method === "POST") {
        const category = url.searchParams.get("category");
        const filename = url.searchParams.get("filename") || "upload.bin";
        const brandId = url.searchParams.get("brandId") || "";
        const brandSlug = url.searchParams.get("brandSlug") || "general";

        if (
          category !== "videos" &&
          category !== "photos" &&
          category !== "music" &&
          category !== "models" &&
          category !== "avatars"
        ) {
          return sendJson(res, 400, {
            error: "category must be videos, photos, music, models, or avatars",
          });
        }

        const ext = path.extname(filename).toLowerCase();
        if (!ALLOWED_UPLOAD_EXTENSIONS[category].has(ext)) {
          return sendJson(res, 400, {
            error: `Unsupported file extension '${ext || "(none)"}' for category '${category}'.`,
          });
        }

        const bytes = await readBodyBuffer(req, MAX_UPLOAD_BYTES);
        if (bytes.byteLength === 0) {
          return sendJson(res, 400, { error: "Empty file upload." });
        }

        const saved = store.saveUploadedAsset({
          brandSlug,
          category,
          originalName: filename,
          bytes,
        });

        if (category === "models" || category === "avatars") {
          sendJson(res, 201, { relativePath: saved.relativePath, publicUrl: saved.publicUrl });
          return;
        }

        const kindMap = {
          videos: "local_video",
          photos: "local_photo",
          music: "local_music",
        } as const;

        const source = {
          id: `src-${crypto.randomUUID().slice(0, 10)}`,
          kind: kindMap[category],
          title: path.basename(filename),
          localPath: saved.relativePath,
          images: category === "photos" ? [saved.publicUrl] : [],
          createdAt: new Date().toISOString(),
        };

        if (brandId) {
          const brand = store.getBrand(brandId);
          if (brand) {
            store.saveBrand({ ...brand, sources: [source, ...brand.sources] });
          }
        }

        sendJson(res, 201, { source, publicUrl: saved.publicUrl });
        return;
      }

      // --- AI Guided Brand Discovery Onboarding ---
      if (pathname === "/api/onboarding/chat" && method === "POST") {
        const body = await readJsonBody<{
          brandName?: string;
          websiteUrl?: string;
          enabledSources?: Array<"web" | "local" | "tiktok" | "instagram">;
          ingestedSources?: never[];
          messages?: OnboardingMessage[];
        }>(req);

        const result = await runBrandOnboardingTurn({
          brandName: body.brandName || "",
          websiteUrl: body.websiteUrl,
          enabledSources: body.enabledSources ?? ["web", "local"],
          ingestedSources: body.ingestedSources ?? [],
          messages: body.messages ?? [],
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });

        sendJson(res, 200, result);
        return;
      }

      // --- AI Content Enhancer & Creative Art Direction ---
      if (pathname === "/api/ai/enhance" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          mode?: EnhanceMode;
          inputText?: string;
          slideContext?: { eyebrow: string; headline: string; body: string; role: string };
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        const allowedModes = new Set<EnhanceMode>(["prompt", "script", "caption", "slide"]);
        const mode = body.mode && allowedModes.has(body.mode) ? body.mode : "prompt";

        const result = await enhanceUserContentWithAI({
          mode,
          brand,
          inputText: body.inputText || "",
          slideContext: body.slideContext,
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === "/api/ai/redesign" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          kind?: "reel" | "post" | "story" | "storyfilm";
          projectId?: string;
          instruction?: string;
        }>(req);
        if (
          !body.brandId ||
          !body.projectId ||
          (body.kind !== "reel" &&
            body.kind !== "post" &&
            body.kind !== "story" &&
            body.kind !== "storyfilm")
        ) {
          return sendJson(res, 400, {
            error: "brandId, projectId, and kind (reel|post|story|storyfilm) are required",
          });
        }
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        if (body.kind === "reel") {
          const reel = store.getReel(body.projectId);
          if (!reel) return sendJson(res, 404, { error: "Reel not found" });
          const artDirection = await designArtDirectionWithAI({
            brand,
            topic: reel.title,
            instruction: body.instruction,
            previousSurface: reel.renderProps.artDirection?.surfaceStyle,
            allowRealVideo: Boolean(reel.renderProps.backgroundVideoSrc),
            apiKey: process.env.GEMINI_API_KEY,
            textModel: process.env.GEMINI_TEXT_MODEL,
          });
          const updated = store.saveReel({
            ...reel,
            renderProps: {
              ...reel.renderProps,
              artDirection,
              backgroundTheme: mapSurfaceToLegacyTheme(artDirection.surfaceStyle),
              accentColor: artDirection.accentColor,
              highlightColor: artDirection.highlightColor,
            },
          });
          sendJson(res, 200, { artDirection, reel: updated });
          return;
        }

        if (body.kind === "story") {
          const story = store.getStory(body.projectId);
          if (!story) return sendJson(res, 404, { error: "Story not found" });
          const artDirection = await designArtDirectionWithAI({
            brand,
            topic: story.title,
            instruction: body.instruction,
            previousSurface: story.artDirection?.surfaceStyle,
            allowRealVideo: false,
            apiKey: process.env.GEMINI_API_KEY,
            textModel: process.env.GEMINI_TEXT_MODEL,
          });
          const updated = store.saveStory({ ...story, artDirection });
          sendJson(res, 200, { artDirection, story: updated });
          return;
        }

        if (body.kind === "storyfilm") {
          const film = store.getStoryFilm(body.projectId);
          if (!film) return sendJson(res, 404, { error: "StoryFilm not found" });
          const artDirection = await designArtDirectionWithAI({
            brand,
            topic: film.title,
            instruction: body.instruction,
            previousSurface: film.renderProps.artDirection?.surfaceStyle,
            allowRealVideo: false,
            apiKey: process.env.GEMINI_API_KEY,
            textModel: process.env.GEMINI_TEXT_MODEL,
          });
          const latestFilm = store.getStoryFilm(film.id) ?? film;
          const updated = store.saveStoryFilm({
            ...latestFilm,
            renderProps: { ...latestFilm.renderProps, artDirection },
          });
          sendJson(res, 200, { artDirection, storyFilm: updated });
          return;
        }

        const post = store.getPost(body.projectId);
        if (!post) return sendJson(res, 404, { error: "Post not found" });
        const artDirection = await designArtDirectionWithAI({
          brand,
          topic: post.title,
          instruction: body.instruction,
          previousSurface: post.artDirection?.surfaceStyle,
          allowRealVideo: false,
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });
        const updated = store.savePost({
          ...post,
          artDirection,
          backgroundTheme: mapSurfaceToLegacyTheme(artDirection.surfaceStyle),
          accentColor: artDirection.accentColor,
          highlightColor: artDirection.highlightColor,
        });
        sendJson(res, 200, { artDirection, post: updated });
        return;
      }

      // --- Marketing Psychology Advisor & Express Batch Factory ---
      if (pathname === "/api/marketing/advice" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          topic?: string;
          angle?: string;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });
        const angleParsed = MarketingAngleSchema.safeParse(body.angle);
        const advice = await generateMarketingAdvice({
          brand,
          topic: body.topic || brand.tagline || brand.name,
          angle: angleParsed.success ? angleParsed.data : "loss-aversion",
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });
        sendJson(res, 200, { advice });
        return;
      }

      if (pathname === "/api/factory/pack" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          topic?: string;
          angle?: string;
          avatarId?: string;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });
        const angleParsed = MarketingAngleSchema.safeParse(body.angle);
        const avatar = body.avatarId ? store.getAvatar(body.avatarId) : null;

        const pack = await generateExpressContentPack({
          brand,
          topic: body.topic || brand.tagline || brand.name,
          angle: angleParsed.success ? angleParsed.data : "loss-aversion",
          avatarImageUrl: avatar?.referenceImageUrl || undefined,
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });
        store.saveReel(pack.reel);
        store.savePost(pack.post);
        store.saveStory(pack.story);
        sendJson(res, 201, pack);
        return;
      }

      // --- Story Arcs (9:16 Stories) ---
      if (pathname === "/api/stories" && method === "GET") {
        const brandId = url.searchParams.get("brandId") || undefined;
        sendJson(res, 200, { stories: store.listStories(brandId) });
        return;
      }

      if (pathname === "/api/stories/generate" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          topic?: string;
          angle?: string;
          avatarId?: string;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });
        const angleParsed = MarketingAngleSchema.safeParse(body.angle);
        const avatar = body.avatarId ? store.getAvatar(body.avatarId) : null;

        const story = await generateStoryArcProject({
          brand,
          topic: body.topic || brand.tagline || brand.name,
          angle: angleParsed.success ? angleParsed.data : "curiosity-gap",
          avatarImageUrl: avatar?.referenceImageUrl || undefined,
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });
        store.saveStory(story);
        sendJson(res, 201, { story });
        return;
      }

      const storyActionMatch = /^\/api\/stories\/([a-zA-Z0-9_-]+)(?:\/(render))?$/.exec(pathname);
      if (storyActionMatch?.[1]) {
        const storyId = storyActionMatch[1];
        const action = storyActionMatch[2];
        const story = store.getStory(storyId);
        if (!story) return sendJson(res, 404, { error: "Story not found" });

        if (!action && method === "PUT") {
          const patch = await readJsonBody<Record<string, unknown>>(req);
          const updated = store.saveStory(
            StoryProjectSchema.parse({ ...story, ...patch, id: storyId }),
          );
          sendJson(res, 200, { story: updated });
          return;
        }
        if (action === "render" && method === "POST") {
          const brand = store.getBrand(story.brandId);
          if (!brand) return sendJson(res, 404, { error: "Brand not found" });
          const job = renderer.startStoryRender(brand, story);
          sendJson(res, 202, { job });
          return;
        }
      }

      // --- Higgsfield-Style AI Visual Studio (2D/3D Renders via Nano Banana 3 + Cinema Video via Gemini Omni) ---
      const resolveOptionalLocalAsset = (rawUrl?: string): string | undefined => {
        if (!rawUrl?.trim()) return undefined;
        const trimmed = rawUrl.trim();
        if (!trimmed.startsWith("/workspace-files/")) {
          throw new Error(
            "Las imágenes de referencia deben ser archivos cargados en tu workspace local.",
          );
        }
        const rel = decodeURIComponent(trimmed.slice("/workspace-files/".length));
        return store.resolveSafePublicFilePath(rel);
      };

      if (pathname === "/api/visuals" && method === "GET") {
        const brandId = url.searchParams.get("brandId") || undefined;
        sendJson(res, 200, { visuals: store.listVisualAssets(brandId) });
        return;
      }

      if (pathname === "/api/visuals/generate-image" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          prompt?: string;
          stylePreset?: string;
          aspectRatio?: string;
          transparentBackground?: boolean;
          referenceImageUrls?: string[];
          addToBrandPhotos?: boolean;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        const styleParsed = VisualStylePresetSchema.safeParse(body.stylePreset);
        const stylePreset = styleParsed.success ? styleParsed.data : "product-3d-octane";
        const aspectParsed = VisualAssetAspectSchema.safeParse(body.aspectRatio);
        const aspectRatio = aspectParsed.success ? aspectParsed.data : "9:16";

        let refPaths: string[] = [];
        try {
          refPaths = (body.referenceImageUrls ?? [])
            .map((u) => resolveOptionalLocalAsset(u))
            .filter((p): p is string => Boolean(p));
        } catch (err) {
          return sendJson(res, 400, {
            ok: false,
            message: err instanceof Error ? err.message : "Referencia local inválida.",
          });
        }

        const safeSlug = slugifyName(brand.slug);
        const assetId = `vis-${crypto.randomUUID().slice(0, 8)}`;
        const pngRel = `uploads/${safeSlug}/photos/${assetId}-${Date.now()}.png`;
        const pngFullPath = store.resolveSafeFilePath(pngRel);

        const result = await generateVisualImageWithAI({
          brand,
          prompt: body.prompt || "",
          stylePreset,
          aspectRatio,
          transparentBackground: body.transparentBackground,
          referenceImageLocalPaths: refPaths,
          outputPngPath: pngFullPath,
          apiKey: process.env.GEMINI_API_KEY,
        });
        if (!result.ok) {
          sendJson(res, 400, result);
          return;
        }

        const publicUrl = `/workspace-files/${pngRel}`;
        const asset = store.saveVisualAsset({
          id: assetId,
          brandId: brand.id,
          kind: "image",
          title: (body.prompt || "Visual 2D/3D IA").trim().slice(0, 64),
          prompt: (body.prompt || "").trim(),
          stylePreset,
          aspectRatio,
          model: result.model,
          url: publicUrl,
          transparentBackground: Boolean(body.transparentBackground),
          referenceImageUrl: body.referenceImageUrls?.[0],
          estimatedUsd: result.estimatedUsd,
          createdAt: new Date().toISOString(),
        });

        if (body.addToBrandPhotos !== false) {
          const latestBrand = store.getBrand(brand.id) ?? brand;
          store.saveBrand({
            ...latestBrand,
            sources: [
              {
                id: `src-${assetId}`,
                kind: "local_photo",
                title: `IA · ${asset.title.slice(0, 42)}`,
                localPath: pngRel,
                images: [publicUrl],
                createdAt: asset.createdAt,
              },
              ...latestBrand.sources,
            ],
          });
        }

        sendJson(res, 201, { ok: true, message: result.message, asset });
        return;
      }

      if (pathname === "/api/visuals/generate-video" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          prompt?: string;
          aspectRatio?: string;
          quality?: string;
          durationSeconds?: number;
          firstFrameUrl?: string;
          lastFrameUrl?: string;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        let firstFrameLocalPath: string | undefined;
        let lastFrameLocalPath: string | undefined;
        try {
          firstFrameLocalPath = resolveOptionalLocalAsset(body.firstFrameUrl);
          lastFrameLocalPath = resolveOptionalLocalAsset(body.lastFrameUrl);
        } catch (err) {
          return sendJson(res, 400, {
            ok: false,
            message: err instanceof Error ? err.message : "Fotograma local inválido.",
          });
        }

        const aspectParsed = StoryFilmAspectSchema.safeParse(body.aspectRatio);
        const aspectRatio = aspectParsed.success ? aspectParsed.data : "9:16";
        const qualityParsed = AiVideoQualitySchema.safeParse(body.quality);
        const quality = qualityParsed.success ? qualityParsed.data : "720p";

        const safeSlug = slugifyName(brand.slug);
        const assetId = `vid-${crypto.randomUUID().slice(0, 8)}`;
        const mp4Rel = `uploads/${safeSlug}/videos/${assetId}-${Date.now()}.mp4`;
        const mp4FullPath = store.resolveSafeFilePath(mp4Rel);

        const result = await generateAiVideoClip({
          prompt: body.prompt || "",
          aspectRatio,
          durationSeconds: Number(body.durationSeconds ?? 5),
          quality,
          outputMp4Path: mp4FullPath,
          firstFrameLocalPath,
          lastFrameLocalPath,
          apiKey: process.env.GEMINI_API_KEY,
        });
        if (!result.ok) {
          sendJson(res, 400, result);
          return;
        }

        const publicUrl = `/workspace-files/${mp4Rel}`;
        const asset = store.saveVisualAsset({
          id: assetId,
          brandId: brand.id,
          kind: "video",
          title: (body.prompt || "Clip Cine IA").trim().slice(0, 64),
          prompt: (body.prompt || "").trim(),
          stylePreset: "product-3d-octane",
          aspectRatio,
          model: result.model,
          url: publicUrl,
          transparentBackground: false,
          referenceImageUrl: body.firstFrameUrl?.trim() || undefined,
          lastFrameImageUrl: body.lastFrameUrl?.trim() || undefined,
          durationSeconds: result.durationSeconds,
          quality,
          estimatedUsd: result.estimatedUsd,
          createdAt: new Date().toISOString(),
        });

        sendJson(res, 201, { ok: true, message: result.message, asset });
        return;
      }

      const visualMatch = /^\/api\/visuals\/([a-zA-Z0-9_-]+)$/.exec(pathname);
      if (visualMatch?.[1] && method === "DELETE") {
        store.deleteVisualAsset(visualMatch[1]);
        sendJson(res, 200, { ok: true });
        return;
      }

      // --- Persistent Brand Avatars (Character Bible) ---
      if (pathname === "/api/avatars" && method === "GET") {
        const brandId = url.searchParams.get("brandId") || undefined;
        sendJson(res, 200, { avatars: store.listAvatars(brandId) });
        return;
      }

      if (pathname === "/api/avatars" && method === "POST") {
        const body = await readJsonBody<Record<string, unknown>>(req);
        const brandId = typeof body.brandId === "string" ? body.brandId : "";
        if (!brandId || !store.getBrand(brandId)) {
          return sendJson(res, 400, { error: "Valid brandId is required" });
        }
        const now = new Date().toISOString();
        const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Presentador";
        const avatar = store.saveAvatar(
          BrandAvatarSchema.parse({
            ...body,
            id: `avatar-${slugifyName(name)}-${crypto.randomUUID().slice(0, 6)}`,
            brandId,
            name,
            createdAt: now,
            updatedAt: now,
          }),
        );
        sendJson(res, 201, { avatar });
        return;
      }

      const avatarMatch = /^\/api\/avatars\/([a-zA-Z0-9_-]+)(?:\/(generate-image))?$/.exec(pathname);
      if (avatarMatch?.[1]) {
        const avatarId = avatarMatch[1];
        const action = avatarMatch[2];
        const avatar = store.getAvatar(avatarId);
        if (!avatar) return sendJson(res, 404, { error: "Avatar not found" });

        if (!action && method === "PUT") {
          const patch = await readJsonBody<Record<string, unknown>>(req);
          const updated = store.saveAvatar(
            BrandAvatarSchema.parse({
              ...avatar,
              ...patch,
              id: avatarId,
              brandId: avatar.brandId,
            }),
          );
          sendJson(res, 200, { avatar: updated });
          return;
        }
        if (!action && method === "DELETE") {
          store.deleteAvatar(avatarId);
          sendJson(res, 200, { ok: true });
          return;
        }
        if (action === "generate-image" && method === "POST") {
          const brand = store.getBrand(avatar.brandId);
          if (!brand) return sendJson(res, 404, { error: "Brand not found" });
          const safeSlug = slugifyName(brand.slug);
          const imgRel = `uploads/${safeSlug}/avatars/${avatar.id}-${Date.now()}.png`;
          const imgFullPath = store.resolveSafeFilePath(imgRel);
          const result = await generateBrandAvatarImage({
            brand,
            name: avatar.name,
            role: avatar.role,
            visualPrompt:
              avatar.visualPrompt ||
              `Friendly charismatic spokesperson representing ${brand.name}`,
            outputPath: imgFullPath,
            apiKey: process.env.GEMINI_API_KEY,
          });
          if (!result.ok) {
            sendJson(res, 400, result);
            return;
          }
          const latestAvatar = store.getAvatar(avatar.id);
          if (!latestAvatar) {
            sendJson(res, 404, { error: "Avatar was deleted during image generation." });
            return;
          }
          const updated = store.saveAvatar({
            ...latestAvatar,
            referenceImageUrl: `/workspace-files/${imgRel}`,
          });
          sendJson(res, 200, { ok: true, message: result.message, avatar: updated });
          return;
        }
      }

      // --- 3D Video-Stories (Storyboard + Shot Routing + 3D Avatar Lip-Sync) ---
      if (pathname === "/api/story-films" && method === "GET") {
        const brandId = url.searchParams.get("brandId") || undefined;
        sendJson(res, 200, { storyFilms: store.listStoryFilms(brandId) });
        return;
      }

      if (pathname === "/api/story-films/generate" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          premise?: string;
          aspectRatio?: string;
          angle?: string;
          avatarId?: string;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });
        const aspectParsed = StoryFilmAspectSchema.safeParse(body.aspectRatio);
        const angleParsed = MarketingAngleSchema.safeParse(body.angle);
        const avatar = body.avatarId ? store.getAvatar(body.avatarId) : null;

        const storyFilm = await generateStoryFilmProject({
          brand,
          premise: body.premise || brand.tagline || brand.name,
          aspectRatio: aspectParsed.success ? aspectParsed.data : "9:16",
          angle: angleParsed.success ? angleParsed.data : "curiosity-gap",
          avatar,
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });
        store.saveStoryFilm(storyFilm);
        sendJson(res, 201, { storyFilm });
        return;
      }

      const storyFilmMatch =
        /^\/api\/story-films\/([a-zA-Z0-9_-]+)(?:\/(voice|render|generate-shot-image|generate-shot-video))?$/.exec(
          pathname,
        );
      if (storyFilmMatch?.[1]) {
        const filmId = storyFilmMatch[1];
        const action = storyFilmMatch[2];
        const film = store.getStoryFilm(filmId);
        if (!film) return sendJson(res, 404, { error: "StoryFilm not found" });

        if (!action && method === "PUT") {
          const patch = await readJsonBody<Record<string, unknown>>(req);
          const candidate = {
            ...film,
            ...patch,
            id: filmId,
            brandId: film.brandId,
          };
          // Keep renderProps duration synced with shot durations and avatar synced if avatarId changed
          if (candidate.renderProps && Array.isArray((candidate.renderProps as { shots?: unknown[] }).shots)) {
            const rp = candidate.renderProps as typeof film.renderProps;
            const totalDur = Math.max(
              6,
              Math.min(
                60,
                Number(rp.shots.reduce((sum, s) => sum + Number(s.durationSeconds || 4), 0).toFixed(2)),
              ),
            );
            rp.durationSeconds = totalDur;
            rp.aspectRatio = (candidate.aspectRatio as typeof rp.aspectRatio) || rp.aspectRatio;
            if (typeof candidate.avatarId === "string" && candidate.avatarId) {
              const av = store.getAvatar(candidate.avatarId);
              if (av) {
                rp.avatarImageUrl = av.referenceImageUrl || undefined;
                rp.avatarName = av.name;
              }
            }
          }
          const updated = store.saveStoryFilm(StoryFilmProjectSchema.parse(candidate));
          sendJson(res, 200, { storyFilm: updated });
          return;
        }

        if (action === "voice" && method === "POST") {
          const body = await readJsonBody<{
            provider?: "gemini" | "voicestudio";
            voiceName?: string;
            voiceStyle?: string;
            script?: string;
          }>(req);
          const brand = store.getBrand(film.brandId);
          const scriptToSpeak =
            body.script?.trim() ||
            film.renderProps.shots
              .map((s) => s.dialogue.trim())
              .filter(Boolean)
              .join(" <short pause> ") ||
            film.fullScript;
          const provider = body.provider || film.voiceProvider;
          const voiceName = body.voiceName?.trim() || film.voiceName || "Zephyr";
          const voiceStyle = body.voiceStyle?.trim() || film.voiceStyle;

          const audioRel = `audio/${film.id}-${Date.now()}.wav`;
          const audioFullPath = store.resolveSafeFilePath(audioRel);

          const synth = await synthesizeVoiceAndCaptions({
            provider,
            script: scriptToSpeak,
            voiceName,
            voiceStyle,
            language: brand?.voiceLanguage || "es-CO",
            brandVocabulary: [
              brand?.name || "",
              ...(brand?.sources.map((s) => s.title) ?? []),
            ].filter(Boolean),
            outputPath: audioFullPath,
            geminiApiKey: process.env.GEMINI_API_KEY,
            geminiTtsModel: process.env.GEMINI_TTS_MODEL,
            voiceStudioUrl: process.env.VOICESTUDIO_URL,
            voiceStudioApiKey: process.env.OMNIVOICE_API_KEY,
          });

          const latestFilm = store.getStoryFilm(film.id) ?? film;
          const targetTotal = Math.max(6, Math.min(60, Number((synth.durationSeconds + 0.3).toFixed(2))));
          const oldTotal = Math.max(
            1,
            latestFilm.renderProps.shots.reduce((sum, s) => sum + s.durationSeconds, 0),
          );
          const rescaledShots = latestFilm.renderProps.shots.map((s) => ({
            ...s,
            durationSeconds: Math.max(
              2,
              Math.min(12, Number(((s.durationSeconds / oldTotal) * targetTotal).toFixed(2))),
            ),
          }));
          const finalTotal = Math.max(
            6,
            Math.min(60, Number(rescaledShots.reduce((sum, s) => sum + s.durationSeconds, 0).toFixed(2))),
          );

          const updated = store.saveStoryFilm({
            ...latestFilm,
            fullScript: scriptToSpeak,
            voiceProvider: provider,
            voiceName,
            voiceStyle,
            renderProps: {
              ...latestFilm.renderProps,
              durationSeconds: finalTotal,
              shots: rescaledShots,
              voiceoverSrc: `/workspace-files/${audioRel}`,
              captions: synth.captions,
            },
          });

          sendJson(res, 200, { storyFilm: updated, durationSeconds: finalTotal });
          return;
        }

        if (action === "generate-shot-image" && method === "POST") {
          const body = await readJsonBody<{
            shotId?: string;
            prompt?: string;
            stylePreset?: string;
            referenceImageUrls?: string[];
          }>(req);
          const targetShot = film.renderProps.shots.find((s) => s.id === body.shotId);
          if (!targetShot) {
            return sendJson(res, 404, { error: "Shot not found in StoryFilm." });
          }
          const brand = store.getBrand(film.brandId);
          if (!brand) return sendJson(res, 404, { error: "Brand not found" });

          let refPaths: string[] = [];
          try {
            refPaths = (body.referenceImageUrls ?? [])
              .map((u) => resolveOptionalLocalAsset(u))
              .filter((p): p is string => Boolean(p));
          } catch (err) {
            return sendJson(res, 400, {
              ok: false,
              message: err instanceof Error ? err.message : "Referencia local inválida.",
            });
          }

          const styleParsed = VisualStylePresetSchema.safeParse(body.stylePreset);
          const stylePreset = styleParsed.success
            ? styleParsed.data
            : targetShot.visualStylePreset;
          const promptToUse =
            body.prompt?.trim() ||
            targetShot.aiVideoPrompt.trim() ||
            `${targetShot.onScreenHeadline || targetShot.title}. ${targetShot.dialogue}`.trim();

          const safeSlug = slugifyName(brand.slug);
          const safeShot = slugifyName(targetShot.id);
          const pngRel = `uploads/${safeSlug}/photos/${film.id}-${safeShot}-${Date.now()}.png`;
          const pngFullPath = store.resolveSafeFilePath(pngRel);

          const result = await generateVisualImageWithAI({
            brand,
            prompt: promptToUse,
            stylePreset,
            aspectRatio: film.aspectRatio,
            referenceImageLocalPaths: refPaths,
            outputPngPath: pngFullPath,
            apiKey: process.env.GEMINI_API_KEY,
          });
          if (!result.ok) {
            sendJson(res, 400, result);
            return;
          }

          const publicUrl = `/workspace-files/${pngRel}`;
          const latestFilm = store.getStoryFilm(film.id) ?? film;
          const updatedShots = latestFilm.renderProps.shots.map((s) =>
            s.id === targetShot.id
              ? {
                  ...s,
                  engine: "visual-scene" as const,
                  visualStylePreset: stylePreset,
                  visualImageSrc: publicUrl,
                  aiVideoPrompt: promptToUse,
                  aiVideoFirstFrameSrc: publicUrl,
                }
              : s,
          );
          const updated = store.saveStoryFilm({
            ...latestFilm,
            renderProps: {
              ...latestFilm.renderProps,
              shots: updatedShots,
            },
          });

          // Also mirror in the unified Higgsfield-style Visual Studio gallery
          store.saveVisualAsset({
            id: `vis-${crypto.randomUUID().slice(0, 8)}`,
            brandId: brand.id,
            kind: "image",
            title: `${targetShot.title} · ${film.title.slice(0, 32)}`,
            prompt: promptToUse,
            stylePreset,
            aspectRatio: film.aspectRatio,
            model: result.model,
            url: publicUrl,
            transparentBackground: false,
            estimatedUsd: result.estimatedUsd,
            createdAt: new Date().toISOString(),
          });

          sendJson(res, 200, { ok: true, message: result.message, storyFilm: updated });
          return;
        }

        if (action === "generate-shot-video" && method === "POST") {
          const body = await readJsonBody<{
            shotId?: string;
            prompt?: string;
            quality?: string;
            durationSeconds?: number;
            firstFrameUrl?: string;
            lastFrameUrl?: string;
          }>(req);

          const targetShot = film.renderProps.shots.find((s) => s.id === body.shotId);
          if (!targetShot) {
            return sendJson(res, 404, { error: "Shot not found in StoryFilm." });
          }

          const resolveOptionalLocalFrame = (rawUrl?: string): string | undefined => {
            if (!rawUrl?.trim()) return undefined;
            const trimmed = rawUrl.trim();
            if (!trimmed.startsWith("/workspace-files/")) {
              throw new Error(
                "Los fotogramas de referencia deben ser imágenes cargadas en tu workspace local.",
              );
            }
            const rel = decodeURIComponent(trimmed.slice("/workspace-files/".length));
            return store.resolveSafePublicFilePath(rel);
          };

          let firstFrameLocalPath: string | undefined;
          let lastFrameLocalPath: string | undefined;
          try {
            firstFrameLocalPath = resolveOptionalLocalFrame(body.firstFrameUrl);
            lastFrameLocalPath = resolveOptionalLocalFrame(body.lastFrameUrl);
          } catch (err) {
            return sendJson(res, 400, {
              ok: false,
              message: err instanceof Error ? err.message : "Ruta de fotograma inválida.",
            });
          }

          const qualityParsed = AiVideoQualitySchema.safeParse(body.quality);
          const quality = qualityParsed.success ? qualityParsed.data : targetShot.aiVideoQuality;
          const promptToUse =
            body.prompt?.trim() ||
            targetShot.aiVideoPrompt.trim() ||
            `${targetShot.onScreenHeadline || targetShot.title}. ${targetShot.dialogue}`.trim();

          const brand = store.getBrand(film.brandId);
          const safeSlug = slugifyName(brand?.slug || "general");
          const safeShot = slugifyName(targetShot.id);
          const mp4Rel = `uploads/${safeSlug}/videos/${film.id}-${safeShot}-${Date.now()}.mp4`;
          const mp4FullPath = store.resolveSafeFilePath(mp4Rel);

          const result = await generateAiVideoClip({
            prompt: promptToUse,
            aspectRatio: film.aspectRatio,
            durationSeconds: Number(body.durationSeconds ?? targetShot.durationSeconds ?? 4),
            quality,
            outputMp4Path: mp4FullPath,
            firstFrameLocalPath,
            lastFrameLocalPath,
            apiKey: process.env.GEMINI_API_KEY,
          });

          if (!result.ok) {
            sendJson(res, 400, result);
            return;
          }

          const latestFilm = store.getStoryFilm(film.id) ?? film;
          const updatedShots = latestFilm.renderProps.shots.map((s) =>
            s.id === targetShot.id
              ? {
                  ...s,
                  engine: "ai-video" as const,
                  durationSeconds: Math.max(2, Math.min(12, result.durationSeconds)),
                  aiVideoPrompt: promptToUse,
                  aiVideoQuality: quality,
                  aiVideoSrc: `/workspace-files/${mp4Rel}`,
                  aiVideoFirstFrameSrc: body.firstFrameUrl?.trim() || s.aiVideoFirstFrameSrc,
                  aiVideoLastFrameSrc: body.lastFrameUrl?.trim() || s.aiVideoLastFrameSrc,
                }
              : s,
          );
          const totalDuration = Math.max(
            6,
            Math.min(
              60,
              Number(updatedShots.reduce((sum, s) => sum + s.durationSeconds, 0).toFixed(2)),
            ),
          );
          const updated = store.saveStoryFilm({
            ...latestFilm,
            renderProps: {
              ...latestFilm.renderProps,
              durationSeconds: totalDuration,
              shots: updatedShots,
            },
          });

          sendJson(res, 200, {
            ok: true,
            message: result.message,
            estimatedUsd: result.estimatedUsd,
            storyFilm: updated,
          });
          return;
        }

        if (action === "render" && method === "POST") {
          const job = renderer.startStoryFilmRender(film);
          sendJson(res, 202, { job });
          return;
        }
      }

      // --- Reels CRUD, AI Generation, Voice Synthesis & Rendering ---
      if (pathname === "/api/reels" && method === "GET") {
        const brandId = url.searchParams.get("brandId") || undefined;
        sendJson(res, 200, { reels: store.listReels(brandId) });
        return;
      }

      if (pathname === "/api/reels/generate" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          topic?: string;
          backgroundTheme?: string;
          marketingAngle?: string;
          avatarId?: string;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        const bgParsed = body.backgroundTheme
          ? BackgroundThemeSchema.safeParse(body.backgroundTheme)
          : null;
        const angleParsed = body.marketingAngle
          ? MarketingAngleSchema.safeParse(body.marketingAngle)
          : null;
        const avatar = body.avatarId ? store.getAvatar(body.avatarId) : null;

        const reel = await generateViralReelProject({
          brand,
          topic: body.topic || brand.tagline || brand.name,
          backgroundTheme: bgParsed?.success ? bgParsed.data : undefined,
          marketingAngle: angleParsed?.success ? angleParsed.data : undefined,
          avatarImageUrl: avatar?.referenceImageUrl || undefined,
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });

        store.saveReel(reel);
        sendJson(res, 201, { reel });
        return;
      }

      const reelActionMatch = /^\/api\/reels\/([a-zA-Z0-9_-]+)(?:\/(voice|render|to-post))?$/.exec(
        pathname,
      );
      if (reelActionMatch?.[1]) {
        const reelId = reelActionMatch[1];
        const action = reelActionMatch[2];
        const reel = store.getReel(reelId);
        if (!reel) return sendJson(res, 404, { error: "Reel not found" });

        if (!action && method === "PUT") {
          const patch = await readJsonBody<Record<string, unknown>>(req);
          const updated = store.saveReel(
            ReelProjectSchema.parse({ ...reel, ...patch, id: reelId }),
          );
          sendJson(res, 200, { reel: updated });
          return;
        }

        if (action === "voice" && method === "POST") {
          const body = await readJsonBody<{
            provider?: "gemini" | "voicestudio";
            voiceName?: string;
            voiceStyle?: string;
            script?: string;
          }>(req);
          const brand = store.getBrand(reel.brandId);
          const scriptToSpeak = body.script?.trim() || reel.script;
          const provider = body.provider || reel.voiceProvider;
          const voiceName = body.voiceName?.trim() || reel.voiceName || "Zephyr";
          const voiceStyle = body.voiceStyle?.trim() || reel.voiceStyle;

          const audioRel = `audio/${reel.id}-${Date.now()}.wav`;
          const audioFullPath = store.resolveSafeFilePath(audioRel);

          const synth = await synthesizeVoiceAndCaptions({
            provider,
            script: scriptToSpeak,
            voiceName,
            voiceStyle,
            language: brand?.voiceLanguage || "es-CO",
            brandVocabulary: [
              brand?.name || "",
              ...(brand?.sources.map((s) => s.title) ?? []),
            ].filter(Boolean),
            outputPath: audioFullPath,
            geminiApiKey: process.env.GEMINI_API_KEY,
            geminiTtsModel: process.env.GEMINI_TTS_MODEL,
            voiceStudioUrl: process.env.VOICESTUDIO_URL,
            voiceStudioApiKey: process.env.OMNIVOICE_API_KEY,
          });

          const durationSeconds = Number(Math.max(8, synth.durationSeconds + 0.25).toFixed(2));
          const updatedBeats = reel.renderProps.beats.map((b, i, arr) => ({
            ...b,
            atSeconds: i === 0 ? 0 : Number(((durationSeconds * i) / arr.length).toFixed(2)),
          }));

          const updated = store.saveReel({
            ...reel,
            script: scriptToSpeak,
            voiceProvider: provider,
            voiceName,
            voiceStyle,
            renderProps: {
              ...reel.renderProps,
              durationSeconds,
              voiceoverSrc: `/workspace-files/${audioRel}`,
              captions: synth.captions,
              beats: updatedBeats,
            },
          });

          sendJson(res, 200, { reel: updated, durationSeconds });
          return;
        }

        if (action === "render" && method === "POST") {
          const job = renderer.startReelRender(reel);
          sendJson(res, 202, { job });
          return;
        }

        if (action === "to-post" && method === "POST") {
          const body = await readJsonBody<{ format?: string; singleSlideOnly?: boolean }>(req);
          const brand = store.getBrand(reel.brandId);
          if (!brand) return sendJson(res, 404, { error: "Brand not found" });
          const fmt = PostFormatSchema.safeParse(body.format);
          const post = convertReelToPostProject({
            brand,
            reel,
            format: fmt.success ? fmt.data : "4:5",
            singleSlideOnly: Boolean(body.singleSlideOnly),
          });
          store.savePost(post);
          sendJson(res, 201, { post });
          return;
        }
      }

      // --- Posts & Carousels CRUD, Generation & PNG Export ---
      if (pathname === "/api/posts" && method === "GET") {
        const brandId = url.searchParams.get("brandId") || undefined;
        sendJson(res, 200, { posts: store.listPosts(brandId) });
        return;
      }

      if (pathname === "/api/posts/generate" && method === "POST") {
        const body = await readJsonBody<{
          brandId?: string;
          topic?: string;
          format?: string;
          slideCount?: number;
          backgroundTheme?: string;
          marketingAngle?: string;
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        const fmt = PostFormatSchema.safeParse(body.format);
        const bg = body.backgroundTheme
          ? BackgroundThemeSchema.safeParse(body.backgroundTheme)
          : null;
        const angleParsed = body.marketingAngle
          ? MarketingAngleSchema.safeParse(body.marketingAngle)
          : null;

        const post = await generatePostFromResource({
          brand,
          topic: body.topic || brand.tagline || brand.name,
          format: fmt.success ? fmt.data : "4:5",
          slideCount: body.slideCount ?? 4,
          backgroundTheme: bg?.success ? bg.data : undefined,
          marketingAngle: angleParsed?.success ? angleParsed.data : undefined,
          apiKey: process.env.GEMINI_API_KEY,
          textModel: process.env.GEMINI_TEXT_MODEL,
        });
        store.savePost(post);
        sendJson(res, 201, { post });
        return;
      }

      const postActionMatch = /^\/api\/posts\/([a-zA-Z0-9_-]+)(?:\/(render))?$/.exec(pathname);
      if (postActionMatch?.[1]) {
        const postId = postActionMatch[1];
        const action = postActionMatch[2];
        const post = store.getPost(postId);
        if (!post) return sendJson(res, 404, { error: "Post not found" });

        if (!action && method === "PUT") {
          const patch = await readJsonBody<Record<string, unknown>>(req);
          const updated = store.savePost(
            PostProjectSchema.parse({ ...post, ...patch, id: postId }),
          );
          sendJson(res, 200, { post: updated });
          return;
        }

        if (action === "render" && method === "POST") {
          const brand = store.getBrand(post.brandId);
          if (!brand) return sendJson(res, 404, { error: "Brand not found" });
          const job = renderer.startPostRender(brand, post);
          sendJson(res, 202, { job });
          return;
        }
      }

      // --- Render Job Progress ---
      const jobMatch = /^\/api\/jobs\/([a-zA-Z0-9_-]+)$/.exec(pathname);
      if (jobMatch?.[1] && method === "GET") {
        const job = renderer.getJob(jobMatch[1]);
        if (!job) return sendJson(res, 404, { error: "Job not found" });
        sendJson(res, 200, { job });
        return;
      }

      // Serve production Vite client bundle if present (with realpath symlink containment)
      const distDir = path.resolve(projectRoot, "dist/client");
      if (existsSync(distDir) && method === "GET" && !pathname.startsWith("/api/")) {
        const realDistDir = realpathSync(distDir);
        const realDistWithSep = realDistDir.endsWith(path.sep)
          ? realDistDir
          : `${realDistDir}${path.sep}`;

        const target = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
        const resolved = path.resolve(distDir, target);
        if (existsSync(resolved) && statSync(resolved).isFile()) {
          const realTarget = realpathSync(resolved);
          if (realTarget.startsWith(realDistWithSep)) {
            serveStaticFileWithRange(req, res, realTarget, { mimeMap: APP_MIME_TYPES });
            return;
          }
          sendJson(res, 403, { error: "Forbidden static file path." });
          return;
        }
        serveStaticFileWithRange(req, res, path.join(realDistDir, "index.html"), {
          mimeMap: APP_MIME_TYPES,
        });
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        sendJson(res, 413, { error: error.message });
        return;
      }
      const msg = error instanceof Error ? error.message : "Internal server error";
      sendJson(res, 500, { error: msg });
    }
  });

  return { server, port, store, setup, renderer };
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  const { server, port } = createReelForgeServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(JSON.stringify({ event: "reelforge_api_listening", url: `http://127.0.0.1:${port}` }));
  });
}
