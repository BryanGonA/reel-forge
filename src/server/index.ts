import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BackgroundThemeSchema,
  BrandProfileSchema,
  PostFormatSchema,
  PostProjectSchema,
  ReelProjectSchema,
} from "../shared/types.ts";
import { mapSurfaceToLegacyTheme } from "../shared/art-direction.ts";
import {
  designArtDirectionWithAI,
  enhanceUserContentWithAI,
  type EnhanceMode,
} from "./services/ai-director.ts";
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

const ALLOWED_UPLOAD_EXTENSIONS: Record<"videos" | "photos" | "music", Set<string>> = {
  videos: new Set([".mp4", ".mov", ".webm", ".m4v"]),
  photos: new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]),
  music: new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg"]),
};

// Strictly safe media & caption MIME map for /workspace-files/ (never .html, .svg, or .js)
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

        if (category !== "videos" && category !== "photos" && category !== "music") {
          return sendJson(res, 400, { error: "category must be videos, photos, or music" });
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
          kind?: "reel" | "post";
          projectId?: string;
          instruction?: string;
        }>(req);
        if (!body.brandId || !body.projectId || (body.kind !== "reel" && body.kind !== "post")) {
          return sendJson(res, 400, { error: "brandId, projectId, and kind (reel|post) are required" });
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
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        const bgParsed = body.backgroundTheme
          ? BackgroundThemeSchema.safeParse(body.backgroundTheme)
          : null;

        const reel = await generateViralReelProject({
          brand,
          topic: body.topic || brand.tagline || brand.name,
          backgroundTheme: bgParsed?.success ? bgParsed.data : undefined,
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
        }>(req);
        if (!body.brandId) return sendJson(res, 400, { error: "brandId is required" });
        const brand = store.getBrand(body.brandId);
        if (!brand) return sendJson(res, 404, { error: "Brand not found" });

        const fmt = PostFormatSchema.safeParse(body.format);
        const bg = body.backgroundTheme
          ? BackgroundThemeSchema.safeParse(body.backgroundTheme)
          : null;

        const post = await generatePostFromResource({
          brand,
          topic: body.topic || brand.tagline || brand.name,
          format: fmt.success ? fmt.data : "4:5",
          slideCount: body.slideCount ?? 4,
          backgroundTheme: bg?.success ? bg.data : undefined,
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
