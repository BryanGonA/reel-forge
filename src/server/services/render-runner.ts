import { writeFileSync } from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import type {
  BrandProfile,
  PostProject,
  PostStillProps,
  ReelProject,
  Scene3DProject,
  StoryFilmProject,
  StoryProject,
  StoryStillProps,
} from "../../shared/types.ts";
import type { WorkspaceStore } from "../storage/workspace-store.ts";

export interface RenderJobState {
  id: string;
  kind: "reel" | "post" | "story" | "scene3d" | "storyfilm";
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

  startStoryRender(brand: BrandProfile, story: StoryProject): RenderJobState {
    const jobId = `job-${crypto.randomUUID().slice(0, 10)}`;
    const job: RenderJobState = {
      id: jobId,
      kind: "story",
      projectId: story.id,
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

        for (let i = 0; i < story.frames.length; i++) {
          const frame = story.frames[i]!;
          const inputProps: StoryStillProps = {
            id: story.id,
            brandName: brand.name,
            handle: brand.instagramHandle || brand.name,
            storeUrl: brand.websiteUrl.replace(/^https?:\/\//, ""),
            artDirection: story.artDirection,
            accentColor: story.artDirection?.accentColor || brand.accentColor,
            highlightColor: story.artDirection?.highlightColor || brand.highlightColor,
            frameIndex: i,
            totalFrames: story.frames.length,
            assetBaseUrl: this.apiBaseUrl,
            frame,
          };

          const composition = await selectComposition({
            serveUrl,
            id: "StoryArcStill",
            inputProps,
            chromeMode: "chrome-for-testing",
          });

          const pngRel = `renders/${story.id}-frame-${i + 1}.png`;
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
          job.progress = Math.round(((i + 1) / story.frames.length) * 95);
        }

        const latestStory = this.store.getStory(story.id) ?? story;
        this.store.saveStory({ ...latestStory, renderedPngs: pngUrls });

        job.status = "done";
        job.progress = 100;
        job.outputs = pngUrls;
      } catch (error) {
        job.status = "error";
        job.error = error instanceof Error ? error.message : String(error);
      }
    })();

    return job;
  }

  startScene3DRender(scene: Scene3DProject): RenderJobState {
    const jobId = `job-${crypto.randomUUID().slice(0, 10)}`;
    const job: RenderJobState = {
      id: jobId,
      kind: "scene3d",
      projectId: scene.id,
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
          ...scene.renderProps,
          assetBaseUrl: this.apiBaseUrl,
        };

        const composition = await selectComposition({
          serveUrl,
          id: "Scene3DVideo",
          inputProps,
          chromeMode: "chrome-for-testing",
          chromiumOptions: { gl: "angle" },
        });

        const mp4Rel = `renders/${scene.id}.mp4`;
        const mp4Path = this.store.resolveSafeFilePath(mp4Rel);

        await renderMedia({
          composition,
          serveUrl,
          codec: "h264",
          outputLocation: mp4Path,
          inputProps,
          chromeMode: "chrome-for-testing",
          chromiumOptions: { gl: "angle" },
          onProgress: ({ progress }) => {
            job.progress = Math.min(98, Math.max(15, Math.round(15 + progress * 83)));
          },
        });

        const latestScene = this.store.getScene3D(scene.id) ?? scene;
        this.store.saveScene3D({
          ...latestScene,
          lastRenderedMp4: `/workspace-files/${mp4Rel}`,
        });

        job.status = "done";
        job.progress = 100;
        job.outputs = [`/workspace-files/${mp4Rel}`];
      } catch (error) {
        job.status = "error";
        job.error = error instanceof Error ? error.message : String(error);
      }
    })();

    return job;
  }

  startStoryFilmRender(film: StoryFilmProject): RenderJobState {
    const jobId = `job-${crypto.randomUUID().slice(0, 10)}`;
    const job: RenderJobState = {
      id: jobId,
      kind: "storyfilm",
      projectId: film.id,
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
          ...film.renderProps,
          assetBaseUrl: this.apiBaseUrl,
        };

        const composition = await selectComposition({
          serveUrl,
          id: "StoryFilmVideo",
          inputProps,
          chromeMode: "chrome-for-testing",
          chromiumOptions: { gl: "angle" },
        });

        const mp4Rel = `renders/${film.id}.mp4`;
        const mp4Path = this.store.resolveSafeFilePath(mp4Rel);

        await renderMedia({
          composition,
          serveUrl,
          codec: "h264",
          outputLocation: mp4Path,
          inputProps,
          chromeMode: "chrome-for-testing",
          chromiumOptions: { gl: "angle" },
          onProgress: ({ progress }) => {
            job.progress = Math.min(98, Math.max(15, Math.round(15 + progress * 83)));
          },
        });

        const captionRel = `renders/${film.id}.caption.txt`;
        writeFileSync(
          this.store.resolveSafeFilePath(captionRel),
          film.seoCaption || film.title,
          "utf8",
        );

        const latestFilm = this.store.getStoryFilm(film.id) ?? film;
        this.store.saveStoryFilm({
          ...latestFilm,
          lastRenderedMp4: `/workspace-files/${mp4Rel}`,
        });

        job.status = "done";
        job.progress = 100;
        job.outputs = [`/workspace-files/${mp4Rel}`, `/workspace-files/${captionRel}`];
      } catch (error) {
        job.status = "error";
        job.error = error instanceof Error ? error.message : String(error);
      }
    })();

    return job;
  }
}
