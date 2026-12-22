import { writeFileSync } from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import type { BrandProfile, PostProject, PostStillProps, ReelProject } from "../../shared/types.ts";
import type { WorkspaceStore } from "../storage/workspace-store.ts";

export interface RenderJobState {
  id: string;
  kind: "reel" | "post";
  projectId: string;
  status: "queued" | "bundling" | "rendering" | "done" | "error";
  progress: number;
  outputs: string[];
  error?: string;
}

export class RenderRunner {
  private readonly projectRoot: string;
  private readonly store: WorkspaceStore;
  private readonly apiBaseUrl: string;
  private cachedBundlePromise: Promise<string> | null = null;
  private readonly jobs = new Map<string, RenderJobState>();

  constructor(projectRoot: string, store: WorkspaceStore, apiBaseUrl = "http://127.0.0.1:3001") {
    this.projectRoot = path.resolve(projectRoot);
    this.store = store;
    this.apiBaseUrl = apiBaseUrl;
  }

  getJob(jobId: string): RenderJobState | null {
    return this.jobs.get(jobId) ?? null;
  }

  private async ensureBundle(): Promise<string> {
    if (!this.cachedBundlePromise) {
      const entryPoint = path.join(this.projectRoot, "src/remotion/index.ts");
      // Do not pass workspaceDir as publicDir — media is served via assetBaseUrl (/workspace-files/...)
      this.cachedBundlePromise = bundle({
        entryPoint,
        publicDir: null,
      }).catch((err) => {
        this.cachedBundlePromise = null;
        throw err;
      });
    }
    return this.cachedBundlePromise;
  }

  startReelRender(reel: ReelProject): RenderJobState {
    const jobId = `job-${crypto.randomUUID().slice(0, 10)}`;
    const job: RenderJobState = {
      id: jobId,
      kind: "reel",
      projectId: reel.id,
      status: "bundling",
      progress: 5,
      outputs: [],
    };
    this.jobs.set(jobId, job);

    void (async () => {
      try {
        const serveUrl = await this.ensureBundle();
        job.status = "rendering";
        job.progress = 12;

        const inputProps = {
          ...reel.renderProps,
          showSafeZone: false,
          assetBaseUrl: this.apiBaseUrl,
        };

        const composition = await selectComposition({
          serveUrl,
          id: "ViralRetentionReel",
          inputProps,
          chromeMode: "chrome-for-testing",
        });

        const mp4Relative = `renders/${reel.id}.mp4`;
        const mp4Path = this.store.resolveSafeFilePath(mp4Relative);

        await renderMedia({
          composition,
          serveUrl,
          codec: "h264",
          outputLocation: mp4Path,
          inputProps,
          chromeMode: "chrome-for-testing",
          onProgress: ({ progress }) => {
            job.progress = Math.min(98, Math.max(15, Math.round(15 + progress * 83)));
          },
        });

        const captionRelative = `renders/${reel.id}.caption.txt`;
        writeFileSync(
          this.store.resolveSafeFilePath(captionRelative),
          reel.seoCaption || reel.title,
          "utf8",
        );

        const latestReel = this.store.getReel(reel.id) ?? reel;
        const updated = this.store.saveReel({
          ...latestReel,
          lastRenderedMp4: `/workspace-files/${mp4Relative}`,
        });

        job.status = "done";
        job.progress = 100;
        job.outputs = [updated.lastRenderedMp4!, `/workspace-files/${captionRelative}`];
      } catch (error) {
        job.status = "error";
        job.error = error instanceof Error ? error.message : String(error);
      }
    })();

    return job;
  }

  startPostRender(brand: BrandProfile, post: PostProject): RenderJobState {
    const jobId = `job-${crypto.randomUUID().slice(0, 10)}`;
    const job: RenderJobState = {
      id: jobId,
      kind: "post",
      projectId: post.id,
      status: "bundling",
      progress: 5,
      outputs: [],
    };
    this.jobs.set(jobId, job);

    void (async () => {
      try {
        const serveUrl = await this.ensureBundle();
        job.status = "rendering";
        const pngUrls: string[] = [];

        for (let i = 0; i < post.slides.length; i++) {
          const slide = post.slides[i]!;
          const inputProps: PostStillProps = {
            id: post.id,
            brandName: brand.name,
            handle: brand.instagramHandle || brand.name,
            storeUrl: brand.websiteUrl.replace(/^https?:\/\//, ""),
            format: post.format,
            backgroundTheme: post.backgroundTheme,
            artDirection: post.artDirection,
            accentColor: post.accentColor,
            highlightColor: post.highlightColor,
            slideIndex: i,
            totalSlides: post.slides.length,
            assetBaseUrl: this.apiBaseUrl,
            slide,
          };

          const composition = await selectComposition({
            serveUrl,
            id: "SocialPostStill",
            inputProps,
            chromeMode: "chrome-for-testing",
          });

          const pngRel = `renders/${post.id}-slide-${i + 1}.png`;
          const pngPath = this.store.resolveSafeFilePath(pngRel);

          await renderStill({
            composition,
            serveUrl,
            output: pngPath,
            imageFormat: "png",
            inputProps,
            chromeMode: "chrome-for-testing",
          });

          pngUrls.push(`/workspace-files/${pngRel}`);
          job.progress = Math.round(((i + 1) / post.slides.length) * 95);
        }

        const captionRel = `renders/${post.id}.caption.txt`;
        writeFileSync(
          this.store.resolveSafeFilePath(captionRel),
          post.caption || post.title,
          "utf8",
        );

        const latestPost = this.store.getPost(post.id) ?? post;
        this.store.savePost({
          ...latestPost,
          renderedPngs: pngUrls,
        });

        job.status = "done";
        job.progress = 100;
        job.outputs = [...pngUrls, `/workspace-files/${captionRel}`];
      } catch (error) {
        job.status = "error";
        job.error = error instanceof Error ? error.message : String(error);
      }
    })();

    return job;
  }
}
