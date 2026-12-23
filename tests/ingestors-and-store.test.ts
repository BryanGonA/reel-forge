import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createReelForgeServer } from "../src/server/index.ts";
import { sanitizeScultaPipeCode } from "../src/server/services/studio-3d.ts";
import {
  contrastRatio,
  deriveBrandArtDirection,
  ensureReadableArtDirection,
} from "../src/shared/art-direction.ts";
import {
  buildMarketingPromptBlock,
  MARKETING_ANGLE_LIST,
} from "../src/shared/marketing-frameworks.ts";
import { estimateAiVideoClipCost } from "../src/shared/ai-video-pricing.ts";
import {
  convertReelToPostProject,
  generatePostFromResource,
} from "../src/server/services/script-writer.ts";
import {
  buildEstimatedCaptionsFromScript,
  parseWavDurationSeconds,
  synthesizeVoiceAndCaptions,
  wrapPcm16MonoToWav,
} from "../src/server/services/voice-engine.ts";
import { extractWebPageMetadata } from "../src/server/services/web-ingestor.ts";
import { WorkspaceStore } from "../src/server/storage/workspace-store.ts";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("extractWebPageMetadata", () => {
  it("extracts JSON-LD Product title, formatted price, OG description, and safe absolute images", () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Fallback Title</title>
          <meta property="og:description" content="Handmade custom stickers for brands." />
          <meta property="og:image" content="/cdn/og-cover.webp" />
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Product",
              "name": "Etiquetas para agua x50",
              "image": ["/img/water-1.webp", "https://cdn.example.com/water-2.png"],
              "offers": {
                "@type": "Offer",
                "price": "45000",
                "priceCurrency": "COP"
              }
            }
          </script>
        </head>
        <body>
          <h1>Etiquetas resistentes al agua para tus eventos</h1>
          <p>Envío rápido a todo Colombia con impresión profesional.</p>
          <img src="/assets/logo.SVG" />
          <img src="http://169.254.169.254/secret.png" />
          <img src="/assets/extra.jpg" />
        </body>
      </html>
    `;

    const meta = extractWebPageMetadata(html, "https://store.example.com/product/water");
    expect(meta.title).toBe("Etiquetas para agua x50");
    expect(meta.priceLabel).toContain("45");
    expect(meta.priceLabel).toContain("COP");
    expect(meta.description).toBe("Handmade custom stickers for brands.");
    expect(meta.images).toContain("https://store.example.com/img/water-1.webp");
    expect(meta.images).toContain("https://cdn.example.com/water-2.png");
    expect(meta.images).toContain("https://store.example.com/cdn/og-cover.webp");
    expect(meta.images).toContain("https://store.example.com/assets/extra.jpg");
    expect(meta.images.some((u) => u.toLowerCase().endsWith(".svg"))).toBe(false);
    expect(meta.images.some((u) => u.includes("169.254"))).toBe(false);
    expect(meta.transcriptOrCopy).toContain("Etiquetas resistentes al agua");
  });
});

describe("WorkspaceStore & Post converters", () => {
  it("seeds example brand, reel, and carousel, and blocks path traversal and root escape", async () => {
    const root = createTempDir("reelforge-store-");
    const store = new WorkspaceStore(root);
    store.seedDefaultExampleIfEmpty();

    const brands = store.listBrands();
    expect(brands).toHaveLength(1);
    const brand = brands[0]!;
    expect(brand.name).toBe("Demo Studio");

    const reels = store.listReels(brand.id);
    expect(reels).toHaveLength(1);
    const posts = store.listPosts(brand.id);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.slides.length).toBeGreaterThanOrEqual(4);

    // Path traversal & root checks
    expect(() => store.resolveSafeFilePath(".")).toThrow(/traversal/i);
    expect(() => store.resolveSafeFilePath("../../etc/passwd")).toThrow(/traversal/i);
    expect(() => store.resolveSafeFilePath("uploads/\0evil.png")).toThrow(/Invalid/i);
    expect(() => store.getBrand("../evil")).toThrow(/Invalid entity/i);

    // Convert Reel -> 4:5 Carousel & 1:1 Single Post
    const carousel = convertReelToPostProject({
      brand,
      reel: reels[0]!,
      format: "4:5",
      singleSlideOnly: false,
    });
    expect(carousel.sourceReelId).toBe(reels[0]!.id);
    expect(carousel.slides.length).toBeGreaterThanOrEqual(4);
    expect(carousel.format).toBe("4:5");

    const single = convertReelToPostProject({
      brand,
      reel: reels[0]!,
      format: "1:1",
      singleSlideOnly: true,
    });
    expect(single.slides).toHaveLength(1);
    expect(single.format).toBe("1:1");

    // Generate standalone Post from brand resource (async with offline fallback)
    const standalone = await generatePostFromResource({
      brand,
      topic: "3 errores en tus empaques",
      format: "4:5",
      slideCount: 3,
      backgroundTheme: "real-video",
    });
    expect(standalone.slides).toHaveLength(3);
    expect(standalone.backgroundTheme).toBe("studio-paper");
    expect(standalone.artDirection).toBeDefined();
    expect(standalone.artDirection!.surfaceStyle).not.toBe("real-video");

    // Art Direction WCAG readability & niche differentiation
    const fixedLowContrast = ensureReadableArtDirection({
      canvasBg: "#FFF8F0",
      inkColor: "#FFFFFF", // bad low-contrast white on cream
    });
    expect(contrastRatio(fixedLowContrast.canvasBg, fixedLowContrast.inkColor)).toBeGreaterThanOrEqual(4.5);

    const luxuryArt = deriveBrandArtDirection({
      name: "Atelier Café",
      niche: "Café gourmet editorial de lujo",
      tone: "Elegante y sereno",
      accentColor: "#C08457",
      highlightColor: "#E5C185",
      sources: [],
    });
    expect(luxuryArt.surfaceStyle).toBe("luxury-dark");
    expect(luxuryArt.fontMood).toBe("editorial");
  });
});

describe("Voice WAV helpers & VoiceStudio SSRF guard", () => {
  it("wraps PCM16 mono bytes to a valid WAV header and parses exact duration", () => {
    const pcm = Buffer.alloc(24_000 * 2 * 2, 0);
    const wav = wrapPcm16MonoToWav(pcm, 24_000);
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.toString("ascii", 8, 12)).toBe("WAVE");
    expect(parseWavDurationSeconds(wav)).toBe(2);

    const captions = buildEstimatedCaptionsFromScript(
      "¿Por qué tu competencia vende más? <short pause> Mira esto.",
      6,
    );
    expect(captions.length).toBeGreaterThan(5);
    expect(captions.some((c) => c.text.includes("<short"))).toBe(false);
  });

  it("blocks non-local VOICESTUDIO_URL at voice synthesis time", async () => {
    const dir = createTempDir("reelforge-voice-");
    await expect(
      synthesizeVoiceAndCaptions({
        provider: "voicestudio",
        script: "Hola prueba",
        voiceName: "default",
        voiceStyle: "",
        language: "es-CO",
        brandVocabulary: [],
        outputPath: path.join(dir, "out.wav"),
        voiceStudioUrl: "http://169.254.169.254",
      }),
    ).rejects.toThrow(/localhost/i);
  });
});

describe("CLI bin/reel-forge.mjs safety", () => {
  it("rejects unknown subcommands without spawning a shell", () => {
    const binPath = path.resolve(process.cwd(), "bin/reel-forge.mjs");
    const res = spawnSync(process.execPath, [binPath, "evil;echo-pwned"], {
      encoding: "utf8",
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("Unknown reel-forge command");
  });
});

describe("Local HTTP Server API smoke & security checks", () => {
  it("enforces Host/Origin/CSRF, symlink escape, safe MIME CSP, and core API flows", async () => {
    const projectRoot = createTempDir("reelforge-srv-");
    writeFileSync(path.join(projectRoot, ".env"), "GEMINI_API_KEY=SECRET_TEST_KEY\n", "utf8");
    const { server, store } = createReelForgeServer({ projectRoot, port: 0 });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });

    try {
      const addr = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${addr.port}`;

      // 1. Block DNS rebinding (spoofed Host header)
      const spoofedHostStatus = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port: addr.port,
            path: "/api/health",
            method: "GET",
            headers: { Host: "evil.attacker.com" },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on("error", reject);
        req.end();
      });
      expect(spoofedHostStatus).toBe(403);

      // 2. Block cross-origin & cross-site API requests and simple-CORS CSRF POSTs
      const crossOriginRes = await fetch(`${base}/api/setup/status`, {
        headers: { Origin: "https://evil.example.com" },
      });
      expect(crossOriginRes.status).toBe(403);

      const crossSiteRes = await fetch(`${base}/api/setup/status`, {
        headers: { "Sec-Fetch-Site": "cross-site" },
      });
      expect(crossSiteRes.status).toBe(403);

      const csrfSimplePost = await fetch(`${base}/api/setup/keys`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ geminiApiKey: "hacked" }),
      });
      expect(csrfSimplePost.status).toBe(415);

      const csrfUploadNoHeader = await fetch(
        `${base}/api/ingest/upload?category=photos&filename=sample.png&brandSlug=demo`,
        { method: "POST", body: Buffer.from([137, 80, 78, 71]) },
      );
      expect(csrfUploadNoHeader.status).toBe(403);

      // 3. Health & setup status (never leaks raw keys)
      const healthRes = await fetch(`${base}/api/health`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({ ok: true, service: "reel-forge" });

      const statusRes = await fetch(`${base}/api/setup/status`);
      expect(statusRes.status).toBe(200);
      const statusText = await statusRes.text();
      expect(statusText).not.toContain("SECRET_TEST_KEY");

      // 4. VoiceStudio guide endpoint returns safe guide (no remote curl | sh)
      const vsGuideRes = await fetch(`${base}/api/setup/install-voicestudio`, {
        method: "POST",
        headers: { "X-ReelForge-Client": "1" },
      });
      expect(vsGuideRes.status).toBe(200);
      const vsGuide = (await vsGuideRes.json()) as { downloadUrl: string };
      expect(vsGuide.downloadUrl).toBe("https://voicestudio.sh");

      // 5. Seeded brands, reels, and Reel -> Post conversion
      const brandsData = (await (await fetch(`${base}/api/brands`)).json()) as {
        brands: Array<{ id: string }>;
      };
      expect(brandsData.brands.length).toBeGreaterThanOrEqual(1);
      const brandId = brandsData.brands[0]!.id;

      const reelsData = (await (await fetch(`${base}/api/reels?brandId=${brandId}`)).json()) as {
        reels: Array<{ id: string }>;
      };
      expect(reelsData.reels.length).toBe(1);
      const reelId = reelsData.reels[0]!.id;

      const convertRes = await fetch(`${base}/api/reels/${reelId}/to-post`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({ format: "1:1", singleSlideOnly: true }),
      });
      expect(convertRes.status).toBe(201);
      const converted = (await convertRes.json()) as { post: { format: string; slides: unknown[] } };
      expect(converted.post.format).toBe("1:1");
      expect(converted.post.slides).toHaveLength(1);

      // 5b. AI Enhance & AI Redesign endpoints work cleanly (and enforce CSRF)
      const enhanceRes = await fetch(`${base}/api/ai/enhance`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          brandId,
          mode: "prompt",
          inputText: "etiquetas personalizadas",
        }),
      });
      expect(enhanceRes.status).toBe(200);
      const enhanced = (await enhanceRes.json()) as { improvedText: string };
      expect(enhanced.improvedText.length).toBeGreaterThan(10);

      const redesignRes = await fetch(`${base}/api/ai/redesign`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          brandId,
          kind: "reel",
          projectId: reelId,
          instruction: "estilo editorial nocturno elegante",
        }),
      });
      expect(redesignRes.status).toBe(200);
      const redesigned = (await redesignRes.json()) as { artDirection: { styleName: string } };
      expect(redesigned.artDirection.styleName.length).toBeGreaterThan(2);

      // 5c. ReelForge 2.0: Marketing Psychology, Express Factory Pack, Stories, 3D Studio + .glb, Avatars
      expect(MARKETING_ANGLE_LIST.length).toBe(6);
      expect(buildMarketingPromptBlock("loss-aversion")).toContain("Loss Aversion");
      expect(() => sanitizeScultaPipeCode("")).toThrow();
      expect(() => sanitizeScultaPipeCode("a".repeat(20_000))).toThrow();

      const packRes = await fetch(`${base}/api/factory/pack`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          brandId,
          topic: "Empaques premium",
          angle: "loss-aversion",
        }),
      });
      expect(packRes.status).toBe(201);
      const pack = (await packRes.json()) as {
        reel: { id: string };
        post: { id: string };
        story: { id: string; frames: unknown[] };
        advice: { whyItWorks: string };
      };
      expect(pack.story.frames.length).toBeGreaterThanOrEqual(3);
      expect(pack.advice.whyItWorks.length).toBeGreaterThan(10);

      const scene3dRes = await fetch(`${base}/api/scenes3d/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          brandId,
          prompt: "Botella 3D con etiqueta",
          preset: "bottle-label",
        }),
      });
      expect(scene3dRes.status).toBe(201);
      const scene3d = (await scene3dRes.json()) as {
        scene: { id: string; scultaPipeCode: string };
      };
      expect(scene3d.scene.scultaPipeCode).toContain("cylinder");

      // Upload .glb binary model and verify model/gltf-binary + sandbox CSP
      const glbUpload = await fetch(
        `${base}/api/ingest/upload?category=models&filename=bottle.glb&brandSlug=demo`,
        {
          method: "POST",
          headers: { "X-ReelForge-Client": "1" },
          body: Buffer.from("glTF", "ascii"),
        },
      );
      expect(glbUpload.status).toBe(201);
      const glbData = (await glbUpload.json()) as { publicUrl: string };
      const glbServed = await fetch(`${base}${glbData.publicUrl}`);
      expect(glbServed.status).toBe(200);
      expect(glbServed.headers.get("content-type")).toBe("model/gltf-binary");
      expect(glbServed.headers.get("content-security-policy")).toContain("sandbox");

      // Create, update 3D appearance & delete Persistent Avatar
      const avRes = await fetch(`${base}/api/avatars`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          brandId,
          name: "Sofi",
          role: "Host",
          visualPrompt: "Ilustración editorial vibrante",
          avatar3d: {
            skinColor: "#F2C4A2",
            hairColor: "#241916",
            outfitColor: "#E63956",
            accentColor: "#F5C451",
            accessory: "glasses",
          },
        }),
      });
      expect(avRes.status).toBe(201);
      const av = (await avRes.json()) as {
        avatar: { id: string; avatar3d?: { accessory: string } };
      };
      expect(av.avatar.avatar3d?.accessory).toBe("glasses");

      const avPut = await fetch(`${base}/api/avatars/${av.avatar.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          avatar3d: {
            skinColor: "#F2C4A2",
            hairColor: "#241916",
            outfitColor: "#141210",
            accentColor: "#F5C451",
            accessory: "headphones",
          },
        }),
      });
      expect(avPut.status).toBe(200);
      const avUpdated = (await avPut.json()) as {
        avatar: { avatar3d?: { accessory: string; outfitColor: string } };
      };
      expect(avUpdated.avatar.avatar3d?.accessory).toBe("headphones");
      expect(avUpdated.avatar.avatar3d?.outfitColor).toBe("#141210");

      // 5d. 3D Video-Stories (StoryFilm with Shot Routing + 3D Avatar + AI Redesign)
      const sfGenRes = await fetch(`${base}/api/story-films/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          brandId,
          premise: "Cómo un empaque con stickers 3D convierte un pedido en viral",
          aspectRatio: "9:16",
          angle: "curiosity-gap",
          avatarId: av.avatar.id,
        }),
      });
      expect(sfGenRes.status).toBe(201);
      const sfGen = (await sfGenRes.json()) as {
        storyFilm: {
          id: string;
          renderProps: {
            avatarName: string;
            avatar3d?: { accessory: string };
            shots: Array<{ id: string; engine: string; durationSeconds: number }>;
            durationSeconds: number;
          };
        };
      };
      expect(sfGen.storyFilm.renderProps.avatarName).toBe("Sofi");
      expect(sfGen.storyFilm.renderProps.avatar3d?.accessory).toBe("headphones");
      expect(sfGen.storyFilm.renderProps.shots.length).toBeGreaterThanOrEqual(3);

      const sfUpdateRes = await fetch(`${base}/api/story-films/${sfGen.storyFilm.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          aspectRatio: "16:9",
          renderProps: {
            ...sfGen.storyFilm.renderProps,
            shots: sfGen.storyFilm.renderProps.shots.map((s, idx) =>
              idx === 0 ? { ...s, durationSeconds: 5 } : s,
            ),
          },
        }),
      });
      expect(sfUpdateRes.status).toBe(200);
      const sfUpdated = (await sfUpdateRes.json()) as {
        storyFilm: { aspectRatio: string; renderProps: { shots: Array<{ durationSeconds: number }> } };
      };
      expect(sfUpdated.storyFilm.aspectRatio).toBe("16:9");
      expect(sfUpdated.storyFilm.renderProps.shots[0]!.durationSeconds).toBe(5);

      const sfRedesignRes = await fetch(`${base}/api/ai/redesign`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({
          brandId,
          kind: "storyfilm",
          projectId: sfGen.storyFilm.id,
          instruction: "estilo cinematográfico cálido",
        }),
      });
      expect(sfRedesignRes.status).toBe(200);
      const sfRedesigned = (await sfRedesignRes.json()) as {
        artDirection: { styleName: string };
        storyFilm: { id: string };
      };
      expect(sfRedesigned.storyFilm.id).toBe(sfGen.storyFilm.id);
      expect(sfRedesigned.artDirection.styleName.length).toBeGreaterThan(2);

      // 5e. AI Video Shot Engine (Gemini Omni 1.2 Flash pricing + strict local frame path validation)
      const est720 = estimateAiVideoClipCost({ quality: "720p", durationSeconds: 4 });
      expect(est720.model).toBe("gemini-omni-1.2-flash");
      expect(est720.clampedSeconds).toBe(4);
      expect(est720.estimatedUsd).toBeGreaterThan(0.2);
      expect(est720.clipsPerTenUsd).toBeGreaterThanOrEqual(30);
      const estTwoFrames = estimateAiVideoClipCost({
        quality: "360p",
        durationSeconds: 14,
        hasTwoKeyframes: true,
      });
      expect(estTwoFrames.clampedSeconds).toBe(10);

      const firstShotId = sfGen.storyFilm.renderProps.shots[0]!.id;
      const ssrfFrameRes = await fetch(
        `${base}/api/story-films/${sfGen.storyFilm.id}/generate-shot-video`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
          body: JSON.stringify({
            shotId: firstShotId,
            prompt: "Macro shot",
            quality: "720p",
            durationSeconds: 4,
            firstFrameUrl: "http://169.254.169.254/latest/meta-data/",
          }),
        },
      );
      expect(ssrfFrameRes.status).toBe(400);

      const traversalFrameRes = await fetch(
        `${base}/api/story-films/${sfGen.storyFilm.id}/generate-shot-video`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
          body: JSON.stringify({
            shotId: firstShotId,
            prompt: "Macro shot",
            quality: "720p",
            durationSeconds: 4,
            firstFrameUrl: "/workspace-files/../.env",
          }),
        },
      );
      expect(traversalFrameRes.status).toBe(400);

      const delAv = await fetch(`${base}/api/avatars/${av.avatar.id}`, {
        method: "DELETE",
        headers: { "X-ReelForge-Client": "1" },
      });
      expect(delAv.status).toBe(200);

      // 6. Reject dangerous upload extension (.html); allow .gif and serve with sandbox CSP + image/gif
      const badUpload = await fetch(
        `${base}/api/ingest/upload?category=photos&filename=xss.html&brandSlug=demo`,
        {
          method: "POST",
          headers: { "X-ReelForge-Client": "1" },
          body: "<script>alert(1)</script>",
        },
      );
      expect(badUpload.status).toBe(400);

      const okUpload = await fetch(
        `${base}/api/ingest/upload?category=photos&filename=anim.gif&brandSlug=demo`,
        {
          method: "POST",
          headers: { "X-ReelForge-Client": "1" },
          body: Buffer.from("GIF89a", "ascii"),
        },
      );
      expect(okUpload.status).toBe(201);
      const uploaded = (await okUpload.json()) as { publicUrl: string };
      const served = await fetch(`${base}${uploaded.publicUrl}`);
      expect(served.status).toBe(200);
      expect(served.headers.get("content-type")).toBe("image/gif");
      expect(served.headers.get("x-content-type-options")).toBe("nosniff");
      expect(served.headers.get("content-security-policy")).toContain("sandbox");

      // 7. Block stored XSS if .html exists on disk in workspace/uploads AND block symlink escapes
      writeFileSync(path.join(store.uploadsDir, "planted.html"), "<script>alert(1)</script>");
      const blockedHtml = await fetch(`${base}/workspace-files/uploads/planted.html`);
      expect(blockedHtml.status).toBe(403);

      symlinkSync(path.join(projectRoot, ".env"), path.join(store.uploadsDir, "leak.txt"));
      const blockedSymlink = await fetch(`${base}/workspace-files/uploads/leak.txt`);
      expect(blockedSymlink.status).toBe(403);

      // 8. Block workspace traversal and forbidden directories
      const blockedBrands = await fetch(`${base}/workspace-files/brands/${brandId}.json`);
      expect(blockedBrands.status).toBe(403);

      const blockedEncodedSlashTraversal = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port: addr.port,
            path: "/workspace-files/uploads/a/%2e%2e%2f%2e%2e%2f%2e%2e%2f.env",
            method: "GET",
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on("error", reject);
        req.end();
      });
      expect(blockedEncodedSlashTraversal).toBe(403);

      // 9. Reject SSRF web ingestion (including IPv4-mapped IPv6!) and remote VOICESTUDIO_URL
      const ssrfRes = await fetch(`${base}/api/ingest/web`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({ url: "http://[::ffff:127.0.0.1]:3001/api/health" }),
      });
      expect(ssrfRes.status).toBe(500);

      const badVoiceUrl = await fetch(`${base}/api/setup/keys`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ReelForge-Client": "1" },
        body: JSON.stringify({ voiceStudioUrl: "http://169.254.169.254" }),
      });
      expect(badVoiceUrl.status).toBe(400);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 15_000);
});
