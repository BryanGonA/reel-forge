import React, { useEffect, useState } from "react";
import { Player } from "@remotion/player";
import {
  Box,
  CheckCircle2,
  Clapperboard,
  Download,
  Film,
  FolderUp,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  Palette,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Users,
  Wand2,
  Zap,
} from "lucide-react";
import { deriveBrandArtDirection } from "../../shared/art-direction.ts";
import { MARKETING_ANGLE_LIST } from "../../shared/marketing-frameworks.ts";
import type {
  ArtDirection,
  BrandAvatar,
  BrandProfile,
  MarketingAngle,
  PostFormat,
  PostProject,
  ReelProject,
  Scene3DProject,
  SetupStatus,
  StoryFilmProject,
  StoryProject,
} from "../../shared/types.ts";
import { SocialPostStill } from "../../remotion/SocialPostStill.tsx";
import { ViralRetentionReel } from "../../remotion/ViralRetentionReel.tsx";
import { api, type RenderJob } from "../api.ts";
import { AvatarVaultView } from "./tools/AvatarVaultView.tsx";
import { ExpressFactoryView } from "./tools/ExpressFactoryView.tsx";
import { StoryFilmStudioView } from "./tools/StoryFilmStudioView.tsx";
import { StoryStudioView } from "./tools/StoryStudioView.tsx";
import { Studio3DView } from "./tools/Studio3DView.tsx";

const GEMINI_VOICES = ["Zephyr", "Kore", "Leda", "Puck", "Aoede", "Fenrir"];

const FONT_MOOD_LABELS: Record<ArtDirection["fontMood"], string> = {
  playful: "Fredoka · Creativa",
  editorial: "Fraunces · Editorial",
  modern: "Bricolage · Moderna",
  bold: "Syne · Impacto",
};

type ToolTab =
  | "factory"
  | "storyfilms"
  | "reels"
  | "stories"
  | "posts"
  | "studio3d"
  | "avatars";

interface StudioWorkspaceProps {
  brands: BrandProfile[];
  activeBrand: BrandProfile;
  setupStatus: SetupStatus | null;
  onSelectBrand: (brand: BrandProfile) => void;
  onBrandUpdated: (brand: BrandProfile) => void;
  onOpenWizard: () => void;
}

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  brands,
  activeBrand,
  setupStatus,
  onSelectBrand,
  onBrandUpdated,
  onOpenWizard,
}) => {
  const [tool, setTool] = useState<ToolTab>("factory");
  const [reels, setReels] = useState<ReelProject[]>([]);
  const [posts, setPosts] = useState<PostProject[]>([]);
  const [stories, setStories] = useState<StoryProject[]>([]);
  const [storyFilms, setStoryFilms] = useState<StoryFilmProject[]>([]);
  const [scenes3d, setScenes3d] = useState<Scene3DProject[]>([]);
  const [avatars, setAvatars] = useState<BrandAvatar[]>([]);

  const [activeReel, setActiveReel] = useState<ReelProject | null>(null);
  const [activePost, setActivePost] = useState<PostProject | null>(null);
  const [activeStory, setActiveStory] = useState<StoryProject | null>(null);
  const [activeStoryFilm, setActiveStoryFilm] = useState<StoryFilmProject | null>(null);
  const [activeScene3d, setActiveScene3d] = useState<Scene3DProject | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const [newTopic, setNewTopic] = useState("");
  const [marketingAngle, setMarketingAngle] = useState<MarketingAngle>("loss-aversion");
  const [selectedAvatarId, setSelectedAvatarId] = useState("");
  const [quickUrl, setQuickUrl] = useState("");
  const [designPrompt, setDesignPrompt] = useState("");
  const [showSafeZone, setShowSafeZone] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<RenderJob | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [rRes, pRes, stRes, sfRes, scRes, avRes] = await Promise.all([
          api.listReels(activeBrand.id),
          api.listPosts(activeBrand.id),
          api.listStories(activeBrand.id),
          api.listStoryFilms(activeBrand.id),
          api.listScenes3D(activeBrand.id),
          api.listAvatars(activeBrand.id),
        ]);
        if (cancelled) return;
        setReels(rRes.reels);
        setPosts(pRes.posts);
        setStories(stRes.stories);
        setStoryFilms(sfRes.storyFilms);
        setScenes3d(scRes.scenes);
        setAvatars(avRes.avatars);
        setActiveReel(rRes.reels[0] ?? null);
        setActivePost(pRes.posts[0] ?? null);
        setActiveStory(stRes.stories[0] ?? null);
        setActiveStoryFilm(sfRes.storyFilms[0] ?? null);
        setActiveScene3d(scRes.scenes[0] ?? null);
        setActiveSlideIdx(0);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeBrand.id]);

  // Poll active background render job across all 4 formats
  useEffect(() => {
    if (!activeJob || activeJob.status === "done" || activeJob.status === "error") {
      return;
    }
    const timer = setInterval(() => {
      void (async () => {
        try {
          const { job } = await api.getJob(activeJob.id);
          setActiveJob(job);
          if (job.status === "done") {
            const [rRes, pRes, stRes, sfRes, scRes] = await Promise.all([
              api.listReels(activeBrand.id),
              api.listPosts(activeBrand.id),
              api.listStories(activeBrand.id),
              api.listStoryFilms(activeBrand.id),
              api.listScenes3D(activeBrand.id),
            ]);
            setReels(rRes.reels);
            setPosts(pRes.posts);
            setStories(stRes.stories);
            setStoryFilms(sfRes.storyFilms);
            setScenes3d(scRes.scenes);
            if (job.kind === "reel") {
              const found = rRes.reels.find((r) => r.id === job.projectId);
              if (found) setActiveReel(found);
            } else if (job.kind === "post") {
              const found = pRes.posts.find((p) => p.id === job.projectId);
              if (found) setActivePost(found);
            } else if (job.kind === "story") {
              const found = stRes.stories.find((s) => s.id === job.projectId);
              if (found) setActiveStory(found);
            } else if (job.kind === "storyfilm") {
              const found = sfRes.storyFilms.find((s) => s.id === job.projectId);
              if (found) setActiveStoryFilm(found);
            } else if (job.kind === "scene3d") {
              const found = scRes.scenes.find((s) => s.id === job.projectId);
              if (found) setActiveScene3d(found);
            }
            setFeedback("Exportación terminada y lista para descargar.");
          }
        } catch {
          // Keep polling quietly
        }
      })();
    }, 1200);
    return () => clearInterval(timer);
  }, [activeJob, activeBrand.id]);

  const handleQuickIngestWeb = async () => {
    if (!quickUrl.trim()) return;
    setBusyAction("ingest");
    setError(null);
    try {
      const { source } = await api.ingestWeb(quickUrl.trim(), activeBrand.id);
      onBrandUpdated({ ...activeBrand, sources: [source, ...activeBrand.sources] });
      setQuickUrl("");
      setFeedback(`Fuente agregada: ${source.title}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickUpload = async (
    files: FileList | null,
    category: "videos" | "photos" | "music",
  ) => {
    if (!files || files.length === 0) return;
    setBusyAction("upload");
    setError(null);
    try {
      const added = [];
      for (const file of Array.from(files)) {
        const res = await api.uploadLocalFile({
          file,
          category,
          brandId: activeBrand.id,
          brandSlug: activeBrand.slug,
        });
        if (res.source) added.push(res.source);
      }
      onBrandUpdated({ ...activeBrand, sources: [...added, ...activeBrand.sources] });
      setFeedback(`${added.length} archivo(s) cargado(s) en ${category}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnhancePrompt = async () => {
    setBusyAction("enhance-prompt");
    setError(null);
    try {
      const res = await api.enhanceContent({
        brandId: activeBrand.id,
        mode: "prompt",
        inputText: newTopic,
      });
      setNewTopic(res.improvedText);
      setFeedback(res.notes || "Brief optimizado con tu marca.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateReel = async () => {
    setBusyAction("generate-reel");
    setError(null);
    setFeedback(null);
    try {
      const { reel } = await api.generateReel({
        brandId: activeBrand.id,
        topic: newTopic.trim() || `Beneficio principal de ${activeBrand.name}`,
        marketingAngle,
        avatarId: selectedAvatarId || undefined,
      });
      setReels((prev) => [reel, ...prev]);
      setActiveReel(reel);
      setTool("reels");
      setNewTopic("");
      setFeedback(
        `Reel creado con dirección visual «${reel.renderProps.artDirection?.styleName ?? "IA"}».`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleGeneratePost = async (slideCount: number) => {
    setBusyAction("generate-post");
    setError(null);
    setFeedback(null);
    try {
      const { post } = await api.generatePost({
        brandId: activeBrand.id,
        topic: newTopic.trim() || activeBrand.tagline || activeBrand.name,
        format: slideCount === 1 ? "1:1" : "4:5",
        slideCount,
        marketingAngle,
      });
      setPosts((prev) => [post, ...prev]);
      setActivePost(post);
      setActiveSlideIdx(0);
      setTool("posts");
      setNewTopic("");
      setFeedback(
        `${slideCount > 1 ? "Carrusel" : "Post"} generado con dirección visual «${post.artDirection?.styleName ?? "IA"}».`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConvertReelToPost = async (singleSlideOnly: boolean) => {
    if (!activeReel) return;
    setBusyAction("convert");
    setError(null);
    try {
      const { post } = await api.convertReelToPost(activeReel.id, {
        format: singleSlideOnly ? "1:1" : "4:5",
        singleSlideOnly,
      });
      setPosts((prev) => [post, ...prev]);
      setActivePost(post);
      setActiveSlideIdx(0);
      setTool("posts");
      setFeedback(
        singleSlideOnly
          ? "Post 1:1 derivado del Reel."
          : `Carrusel de ${post.slides.length} láminas derivado del Reel.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const persistReel = async (updated: ReelProject) => {
    setActiveReel(updated);
    setReels((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    try {
      await api.updateReel(updated.id, updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const persistPost = async (updated: PostProject) => {
    setActivePost(updated);
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    try {
      await api.updatePost(updated.id, updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRedesignArtDirection = async () => {
    const kind = tool === "reels" ? "reel" : "post";
    const projectId = kind === "reel" ? activeReel?.id : activePost?.id;
    if (!projectId) return;
    setBusyAction("redesign");
    setError(null);
    try {
      const res = await api.redesignArtDirection({
        brandId: activeBrand.id,
        kind,
        projectId,
        instruction: designPrompt.trim() || undefined,
      });
      if (res.reel) {
        setActiveReel(res.reel);
        setReels((prev) => prev.map((r) => (r.id === res.reel!.id ? res.reel! : r)));
      }
      if (res.post) {
        setActivePost(res.post);
        setPosts((prev) => prev.map((p) => (p.id === res.post!.id ? res.post! : p)));
      }
      setDesignPrompt("");
      setFeedback(`Nueva dirección visual aplicada: ${res.artDirection.styleName}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnhanceScript = async () => {
    if (!activeReel) return;
    setBusyAction("enhance-script");
    setError(null);
    try {
      const res = await api.enhanceContent({
        brandId: activeBrand.id,
        mode: "script",
        inputText: activeReel.script,
      });
      await persistReel({ ...activeReel, script: res.improvedText });
      setFeedback(res.notes || "Guion mejorado para mayor retención.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnhanceCaption = async () => {
    setBusyAction("enhance-caption");
    setError(null);
    try {
      if (tool === "reels" && activeReel) {
        const res = await api.enhanceContent({
          brandId: activeBrand.id,
          mode: "caption",
          inputText: activeReel.seoCaption || activeReel.title,
        });
        await persistReel({ ...activeReel, seoCaption: res.improvedText });
        setFeedback(res.notes || "Caption SEO optimizado con IA.");
      } else if (tool === "posts" && activePost) {
        const res = await api.enhanceContent({
          brandId: activeBrand.id,
          mode: "caption",
          inputText: activePost.caption || activePost.title,
        });
        await persistPost({ ...activePost, caption: res.improvedText });
        setFeedback(res.notes || "Caption SEO optimizado con IA.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnhanceSlide = async () => {
    if (!activePost) return;
    const slide = activePost.slides[activeSlideIdx];
    if (!slide) return;
    setBusyAction("enhance-slide");
    setError(null);
    try {
      const res = await api.enhanceContent({
        brandId: activeBrand.id,
        mode: "slide",
        inputText: slide.headline,
        slideContext: {
          eyebrow: slide.eyebrow,
          headline: slide.headline,
          body: slide.body,
          role: slide.role,
        },
      });
      const updatedSlides = activePost.slides.map((s, idx) =>
        idx === activeSlideIdx
          ? {
              ...s,
              eyebrow: res.slideFields?.eyebrow || s.eyebrow,
              headline: res.slideFields?.headline || res.improvedText || s.headline,
              body: res.slideFields?.body ?? s.body,
            }
          : s,
      );
      await persistPost({ ...activePost, slides: updatedSlides });
      setFeedback(res.notes || `Lámina ${activeSlideIdx + 1} pulida con IA.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateVoice = async () => {
    if (!activeReel) return;
    setBusyAction("voice");
    setError(null);
    setFeedback(null);
    try {
      const { reel, durationSeconds } = await api.synthesizeReelVoice(activeReel.id, {
        provider: activeReel.voiceProvider,
        voiceName: activeReel.voiceName,
        voiceStyle: activeReel.voiceStyle,
        script: activeReel.script,
      });
      setActiveReel(reel);
      setReels((prev) => prev.map((r) => (r.id === reel.id ? reel : r)));
      setFeedback(
        `Voz y subtítulos sincronizados (${durationSeconds.toFixed(1)}s · ${reel.renderProps.captions.length} palabras).`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportReel = async () => {
    if (!activeReel) return;
    setError(null);
    setFeedback("Renderizando video MP4 1080×1920...");
    try {
      const { job } = await api.startReelRender(activeReel.id);
      setActiveJob(job);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleExportPost = async () => {
    if (!activePost) return;
    setError(null);
    setFeedback(`Renderizando ${activePost.slides.length} lámina(s) PNG HD...`);
    try {
      const { job } = await api.startPostRender(activePost.id);
      setActiveJob(job);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const activeSlide = activePost?.slides[activeSlideIdx] ?? activePost?.slides[0];
  const currentArtDirection: ArtDirection =
    (tool === "reels" ? activeReel?.renderProps.artDirection : activePost?.artDirection) ??
    deriveBrandArtDirection(activeBrand, tool === "reels");

  const NAV_ITEMS: Array<{
    id: ToolTab;
    label: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    count?: number;
  }> = [
    { id: "factory", label: "Fábrica Express", icon: Zap },
    { id: "storyfilms", label: "Video-Historias 3D", icon: Clapperboard, count: storyFilms.length },
    { id: "reels", label: "Reels 9:16", icon: Film, count: reels.length },
    { id: "stories", label: "Stories 9:16", icon: Smartphone, count: stories.length },
    { id: "posts", label: "Posts y Carruseles", icon: Layers, count: posts.length },
    { id: "studio3d", label: "Estudio 3D", icon: Box, count: scenes3d.length },
    { id: "avatars", label: "Avatares 3D", icon: Users, count: avatars.length },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--rf-ground)] text-[var(--rf-ink)] lg:flex-row">
      {/* LEFT SIDEBAR SHELL (Operate Mode — clean persistent tool navigation) */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-[var(--rf-border)] bg-[var(--rf-surface)] lg:w-[244px] lg:border-r lg:border-b-0">
        <div className="p-4">
          {/* Brand Logo */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--rf-ink)] font-display text-xs font-bold text-white">
                RF
              </div>
              <div>
                <div className="font-display text-sm font-bold leading-tight">ReelForge</div>
                <div className="text-[10px] font-medium text-[var(--rf-muted)]">Suite Creativa 2.0</div>
              </div>
            </div>
            <button
              onClick={onOpenWizard}
              title="Nueva marca o configurar API"
              className="rounded-lg border border-[var(--rf-border)] p-1.5 text-[var(--rf-muted)] hover:border-[var(--rf-ink)] hover:text-[var(--rf-ink)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>

          {/* Active Brand Selector */}
          <div className="mt-4">
            <select
              aria-label="Seleccionar marca"
              value={activeBrand.id}
              onChange={(e) => {
                const found = brands.find((b) => b.id === e.target.value);
                if (found) onSelectBrand(found);
              }}
              className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs font-bold text-[var(--rf-ink)]"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Multi-Tool Navigation */}
          <nav aria-label="Herramientas de estudio" className="mt-4 flex gap-1 overflow-x-auto lg:flex-col">
            {NAV_ITEMS.map((item) => {
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTool(item.id)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-[10px] px-3 py-2 text-xs font-semibold ${
                    active
                      ? "bg-[var(--rf-ink)] text-white"
                      : "text-[var(--rf-muted)] hover:bg-[var(--rf-surface-subtle)] hover:text-[var(--rf-ink)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <item.icon className="h-4 w-4" strokeWidth={1.75} />
                    {item.label}
                  </span>
                  {item.count !== undefined ? (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                        active ? "bg-white/15 text-white" : "bg-[var(--rf-ground)] text-[var(--rf-muted)]"
                      }`}
                    >
                      {item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom System Readiness */}
        <div className="hidden border-t border-[var(--rf-border)] p-4 lg:block">
          <div className="space-y-1.5 text-[11px] font-medium text-[var(--rf-muted)]">
            <div className="flex items-center justify-between">
              <span>Gemini API</span>
              <span className={setupStatus?.geminiConfigured ? "text-emerald-700 font-semibold" : "text-amber-700"}>
                {setupStatus?.geminiConfigured ? "Activa" : "Pendiente"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Motor 3D</span>
              <span className="font-semibold text-emerald-700">
                {setupStatus?.scultaInstalled ? "Three + Sculta" : "Three.js"}
              </span>
            </div>
          </div>
          <button
            onClick={onOpenWizard}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--rf-ink)] hover:border-[var(--rf-ink)]"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} /> Ajustes y Wizard
          </button>
        </div>
      </aside>

      {/* MAIN WORKSPACE CONTENT */}
      <div className="min-w-0 flex-1">
        {/* Alerts & Background Render Job Bar */}
        {(feedback || error || activeJob) ? (
          <div className="mx-auto max-w-[1320px] space-y-2 px-6 pt-5">
            {feedback ? (
              <div className="flex items-center justify-between rounded-[12px] border border-emerald-600/20 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-950">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} /> {feedback}
                </span>
                <button onClick={() => setFeedback(null)} className="text-emerald-700 hover:underline">
                  Cerrar
                </button>
              </div>
            ) : null}
            {error ? (
              <div className="flex items-center justify-between rounded-[12px] border border-rose-600/25 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-950">
                <span>{error}</span>
                <button onClick={() => setError(null)} className="text-rose-700 hover:underline">
                  Cerrar
                </button>
              </div>
            ) : null}
            {activeJob && activeJob.status !== "error" ? (
              <div className="rounded-[12px] border border-[var(--rf-border)] bg-[var(--rf-surface)] px-4 py-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-2">
                    {activeJob.status === "done" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
                    ) : (
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--rf-accent)]" strokeWidth={1.75} />
                    )}
                    Exportación ({activeJob.kind}) · {activeJob.status}
                  </span>
                  <span className="tabular-nums">{activeJob.progress}%</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--rf-stage)]">
                  <div
                    className="h-full bg-[var(--rf-accent)]"
                    style={{ width: `${activeJob.progress}%` }}
                  />
                </div>
                {activeJob.outputs.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {activeJob.outputs.map((out) => (
                      <a
                        key={out}
                        href={out}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-3.5 py-1 text-xs font-semibold text-white hover:opacity-90"
                      >
                        <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {out.split("/").pop()}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <main className="mx-auto max-w-[1320px] px-6 py-6">
          {tool === "factory" ? (
            <ExpressFactoryView
              brand={activeBrand}
              avatars={avatars}
              onPackCreated={(pack) => {
                setReels((prev) => [pack.reel, ...prev]);
                setPosts((prev) => [pack.post, ...prev]);
                setStories((prev) => [pack.story, ...prev]);
                setActiveReel(pack.reel);
                setActivePost(pack.post);
                setActiveStory(pack.story);
                setActiveSlideIdx(0);
              }}
              onJumpToTool={(target) => setTool(target)}
              onFeedback={(msg) => {
                setError(null);
                setFeedback(msg);
              }}
              onError={(msg) => setError(msg)}
            />
          ) : tool === "storyfilms" ? (
            <StoryFilmStudioView
              brand={activeBrand}
              setupStatus={setupStatus}
              storyFilms={storyFilms}
              activeFilm={activeStoryFilm}
              avatars={avatars}
              onSelectFilm={setActiveStoryFilm}
              onFilmCreated={(film) => {
                setStoryFilms((prev) => [film, ...prev]);
                setActiveStoryFilm(film);
              }}
              onFilmUpdated={(film) => {
                setActiveStoryFilm(film);
                setStoryFilms((prev) => prev.map((x) => (x.id === film.id ? film : x)));
              }}
              onStartJob={setActiveJob}
              onFeedback={(msg) => {
                setError(null);
                setFeedback(msg);
              }}
              onError={setError}
            />
          ) : tool === "stories" ? (
            <StoryStudioView
              brand={activeBrand}
              stories={stories}
              activeStory={activeStory}
              avatars={avatars}
              onSelectStory={setActiveStory}
              onStoryCreated={(st) => {
                setStories((prev) => [st, ...prev]);
                setActiveStory(st);
              }}
              onStoryUpdated={(st) => {
                setActiveStory(st);
                setStories((prev) => prev.map((x) => (x.id === st.id ? st : x)));
              }}
              onStartJob={setActiveJob}
              onFeedback={(msg) => {
                setError(null);
                setFeedback(msg);
              }}
              onError={setError}
            />
          ) : tool === "studio3d" ? (
            <Studio3DView
              brand={activeBrand}
              setupStatus={setupStatus}
              scenes={scenes3d}
              activeScene={activeScene3d}
              onSelectScene={setActiveScene3d}
              onSceneCreated={(sc) => {
                setScenes3d((prev) => [sc, ...prev]);
                setActiveScene3d(sc);
              }}
              onSceneUpdated={(sc) => {
                setActiveScene3d(sc);
                setScenes3d((prev) => prev.map((x) => (x.id === sc.id ? sc : x)));
              }}
              onStartJob={setActiveJob}
              onFeedback={(msg) => {
                setError(null);
                setFeedback(msg);
              }}
              onError={setError}
            />
          ) : tool === "avatars" ? (
            <AvatarVaultView
              brand={activeBrand}
              avatars={avatars}
              onAvatarCreated={(av) => setAvatars((prev) => [av, ...prev])}
              onAvatarUpdated={(av) =>
                setAvatars((prev) => prev.map((x) => (x.id === av.id ? av : x)))
              }
              onAvatarDeleted={(id) => setAvatars((prev) => prev.filter((x) => x.id !== id))}
              onFeedback={(msg) => {
                setError(null);
                setFeedback(msg);
              }}
              onError={setError}
            />
          ) : (
            /* REELS & POSTS STUDIO */
            <div className="grid gap-6 lg:grid-cols-12">
              {/* LEFT RAIL */}
              <section className="space-y-5 lg:col-span-3">
                <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
                      Crear pieza con IA
                    </h2>
                    <button
                      disabled={busyAction !== null}
                      onClick={handleEnhancePrompt}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                    >
                      {busyAction === "enhance-prompt" ? (
                        <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                      )}
                      Mejorar idea
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    value={newTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    placeholder="Describe tu idea y elige el ángulo de Marketing Psychology..."
                    className="w-full resize-none rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs leading-relaxed"
                  />

                  <select
                    aria-label="Ángulo de Marketing Psychology"
                    value={marketingAngle}
                    onChange={(e) => setMarketingAngle(e.target.value as MarketingAngle)}
                    className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
                  >
                    {MARKETING_ANGLE_LIST.map((fw) => (
                      <option key={fw.id} value={fw.id}>
                        Psicología: {fw.label}
                      </option>
                    ))}
                  </select>

                  {avatars.length > 0 && tool === "reels" ? (
                    <select
                      aria-label="Avatar en el Reel"
                      value={selectedAvatarId}
                      onChange={(e) => setSelectedAvatarId(e.target.value)}
                      className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
                    >
                      <option value="">Sin avatar en pantalla</option>
                      {avatars.map((a) => (
                        <option key={a.id} value={a.id}>
                          Avatar: {a.name}
                        </option>
                      ))}
                    </select>
                  ) : null}

                  <div className="space-y-2">
                    <button
                      disabled={busyAction !== null}
                      onClick={handleGenerateReel}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
                    >
                      {busyAction === "generate-reel" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Generar Reel 9:16 con IA
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        disabled={busyAction !== null}
                        onClick={() => handleGeneratePost(4)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
                      >
                        <Layers className="h-3.5 w-3.5" strokeWidth={1.75} /> Carrusel 4:5
                      </button>
                      <button
                        disabled={busyAction !== null}
                        onClick={() => handleGeneratePost(1)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-3 py-2 text-xs font-semibold text-[var(--rf-ink)] hover:bg-[var(--rf-surface-subtle)] disabled:opacity-45"
                      >
                        <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} /> Post 1:1
                      </button>
                    </div>
                  </div>
                </div>

                {/* Brand Sources */}
                <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
                      Fuentes de marca
                    </h2>
                    <span className="text-xs font-semibold text-[var(--rf-muted)] tabular-nums">
                      {activeBrand.sources.length}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={quickUrl}
                      onChange={(e) => setQuickUrl(e.target.value)}
                      placeholder="Pegar URL web o producto..."
                      className="flex-1 rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      disabled={busyAction !== null || !quickUrl.trim()}
                      onClick={handleQuickIngestWeb}
                      aria-label="Extraer URL"
                      className="rounded-[10px] bg-[var(--rf-ink)] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      <Globe className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { cat: "videos", label: "Video", accept: "video/*" },
                        { cat: "photos", label: "Foto", accept: "image/*" },
                        { cat: "music", label: "Audio", accept: "audio/*" },
                      ] as const
                    ).map((u) => (
                      <label
                        key={u.cat}
                        className="flex cursor-pointer items-center justify-center gap-1 rounded-[10px] border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] py-1.5 text-[11px] font-semibold hover:border-[var(--rf-accent)]"
                      >
                        <FolderUp className="h-3 w-3" strokeWidth={1.75} /> {u.label}
                        <input
                          type="file"
                          multiple
                          accept={u.accept}
                          className="hidden"
                          onChange={(e) => void handleQuickUpload(e.target.files, u.cat)}
                        />
                      </label>
                    ))}
                  </div>
                  {activeBrand.sources.length > 0 ? (
                    <div className="max-h-32 space-y-1.5 overflow-y-auto">
                      {activeBrand.sources.map((src) => (
                        <div
                          key={src.id}
                          className="flex items-center gap-2 rounded-[10px] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs"
                        >
                          {src.images[0] ? (
                            <img src={src.images[0]} alt="" className="h-6 w-6 rounded object-cover" />
                          ) : (
                            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--rf-muted)]" strokeWidth={1.75} />
                          )}
                          <span className="truncate font-medium">{src.title}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* Project Library */}
                <div className="space-y-2.5 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                  <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
                    {tool === "reels" ? "Tus Reels" : "Tus Posts y Carruseles"}
                  </h2>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto">
                    {tool === "reels"
                      ? reels.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => setActiveReel(r)}
                            className={`w-full rounded-[10px] border px-3 py-2 text-left text-xs ${
                              activeReel?.id === r.id
                                ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)] font-semibold"
                                : "border-transparent bg-[var(--rf-surface-subtle)] hover:border-[var(--rf-border)]"
                            }`}
                          >
                            <div className="truncate">{r.title}</div>
                            <div className="mt-0.5 text-[11px] text-[var(--rf-muted)] tabular-nums">
                              {r.renderProps.artDirection?.styleName ?? r.renderProps.backgroundTheme} ·{" "}
                              {r.renderProps.durationSeconds}s
                            </div>
                          </button>
                        ))
                      : posts.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => {
                              setActivePost(p);
                              setActiveSlideIdx(0);
                            }}
                            className={`w-full rounded-[10px] border px-3 py-2 text-left text-xs ${
                              activePost?.id === p.id
                                ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)] font-semibold"
                                : "border-transparent bg-[var(--rf-surface-subtle)] hover:border-[var(--rf-border)]"
                            }`}
                          >
                            <div className="truncate">{p.title}</div>
                            <div className="mt-0.5 text-[11px] text-[var(--rf-muted)] tabular-nums">
                              {p.format} · {p.slides.length} lámina(s)
                            </div>
                          </button>
                        ))}
                  </div>
                </div>
              </section>

              {/* CENTER GALLERY STAGE */}
              <section className="flex flex-col items-center lg:col-span-5">
                <div className="flex w-full flex-col items-center rounded-[18px] bg-[var(--rf-stage)] px-5 py-6">
                  {tool === "reels" && activeReel ? (
                    <div className="flex w-full flex-col items-center space-y-4">
                      <div className="overflow-hidden rounded-[24px] bg-[#16131C] shadow-[0_24px_56px_rgba(22,19,28,0.22)]">
                        <Player
                          key={`reel-player-${activeReel.id}`}
                          component={ViralRetentionReel}
                          inputProps={{ ...activeReel.renderProps, showSafeZone }}
                          durationInFrames={Math.max(
                            180,
                            Math.round(
                              activeReel.renderProps.durationSeconds * activeReel.renderProps.fps,
                            ),
                          )}
                          compositionWidth={1080}
                          compositionHeight={1920}
                          fps={activeReel.renderProps.fps}
                          controls
                          loop
                          style={{ width: 324, height: 576 }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          onClick={() => setShowSafeZone((v) => !v)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                            showSafeZone
                              ? "border-sky-600/40 bg-sky-50 text-sky-900"
                              : "border-[var(--rf-border)] bg-[var(--rf-surface)] text-[var(--rf-ink)]"
                          }`}
                        >
                          <Shield className="h-3.5 w-3.5" strokeWidth={1.75} /> Zona segura 9:16
                        </button>
                        <button
                          disabled={busyAction !== null}
                          onClick={() => handleConvertReelToPost(false)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
                        >
                          <Layers className="h-3.5 w-3.5" strokeWidth={1.75} /> Convertir a Carrusel
                        </button>
                        <button
                          disabled={busyAction !== null}
                          onClick={() => handleConvertReelToPost(true)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-3.5 py-1.5 text-xs font-semibold hover:bg-[var(--rf-surface-subtle)] disabled:opacity-45"
                        >
                          <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} /> Post
                        </button>
                      </div>
                    </div>
                  ) : tool === "posts" && activePost && activeSlide ? (
                    <div className="flex w-full flex-col items-center space-y-4">
                      <div className="overflow-hidden rounded-[20px] bg-white shadow-[0_24px_56px_rgba(22,19,28,0.18)]">
                        <Player
                          key={`post-player-${activePost.id}-${activePost.format}-${activeSlideIdx}`}
                          component={SocialPostStill}
                          inputProps={{
                            id: activePost.id,
                            brandName: activeBrand.name,
                            handle: activeBrand.instagramHandle || activeBrand.name,
                            storeUrl: activeBrand.websiteUrl.replace(/^https?:\/\//, ""),
                            format: activePost.format,
                            backgroundTheme: activePost.backgroundTheme,
                            artDirection: activePost.artDirection,
                            accentColor: activePost.accentColor,
                            highlightColor: activePost.highlightColor,
                            slideIndex: activeSlideIdx,
                            totalSlides: activePost.slides.length,
                            slide: activeSlide,
                          }}
                          durationInFrames={1}
                          compositionWidth={1080}
                          compositionHeight={activePost.format === "1:1" ? 1080 : 1350}
                          fps={30}
                          style={{
                            width: 360,
                            height: activePost.format === "1:1" ? 360 : 450,
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {activePost.slides.map((s, idx) => (
                          <button
                            key={s.id}
                            onClick={() => setActiveSlideIdx(idx)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                              activeSlideIdx === idx
                                ? "bg-[var(--rf-ink)] text-white"
                                : "border border-[var(--rf-border)] bg-[var(--rf-surface)] text-[var(--rf-muted)]"
                            }`}
                          >
                            {idx + 1} · {s.role}
                          </button>
                        ))}
                      </div>

                      <select
                        aria-label="Formato del post"
                        value={activePost.format}
                        onChange={(e) => {
                          const fmt = e.target.value as PostFormat;
                          void persistPost({ ...activePost, format: fmt });
                        }}
                        className="rounded-full border border-[var(--rf-border)] bg-[var(--rf-surface)] px-3.5 py-1.5 text-xs font-semibold"
                      >
                        <option value="4:5">Vertical 4:5 (1080×1350)</option>
                        <option value="1:1">Cuadrado 1:1 (1080×1080)</option>
                      </select>
                    </div>
                  ) : (
                    <div className="flex h-[480px] flex-col items-center justify-center text-center">
                      <p className="font-display text-base font-bold">Tu escenario está listo</p>
                      <p className="mt-1 max-w-xs text-xs text-[var(--rf-muted)]">
                        Genera una pieza a la izquierda o usa la Fábrica Express para producir un pack completo.
                      </p>
                    </div>
                  )}
                </div>
              </section>

              {/* RIGHT INSPECTOR */}
              <section className="space-y-5 lg:col-span-4">
                {/* Dirección visual IA */}
                <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Palette className="h-4 w-4 text-[var(--rf-accent)]" strokeWidth={1.75} />
                      <h2 className="font-display text-sm font-bold">Dirección visual IA</h2>
                    </div>
                    <span className="rounded-full bg-[var(--rf-surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rf-muted)]">
                      {FONT_MOOD_LABELS[currentArtDirection.fontMood]}
                    </span>
                  </div>

                  <div className="rounded-[10px] bg-[var(--rf-surface-subtle)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{currentArtDirection.styleName}</span>
                      <div className="flex items-center gap-1">
                        {[
                          currentArtDirection.canvasBg,
                          currentArtDirection.secondaryBg,
                          currentArtDirection.accentColor,
                          currentArtDirection.highlightColor,
                        ].map((hex, idx) => (
                          <span
                            key={`${hex}-${idx}`}
                            title={hex}
                            className="h-4 w-4 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    {currentArtDirection.rationale ? (
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--rf-muted)]">
                        {currentArtDirection.rationale}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex gap-2">
                    <input
                      value={designPrompt}
                      onChange={(e) => setDesignPrompt(e.target.value)}
                      placeholder="Ej. tono noche editorial, más minimalista..."
                      className="min-w-0 flex-1 rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs"
                    />
                    <button
                      disabled={busyAction !== null || (tool === "reels" ? !activeReel : !activePost)}
                      onClick={handleRedesignArtDirection}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
                    >
                      {busyAction === "redesign" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Rediseñar
                    </button>
                  </div>
                </div>

                {tool === "reels" && activeReel ? (
                  <>
                    <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                      <div className="flex items-center justify-between">
                        <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-bold">
                          <Mic className="h-4 w-4 text-[var(--rf-accent)]" strokeWidth={1.75} />
                          Guion y voz expresiva
                        </h2>
                        <button
                          disabled={busyAction !== null}
                          onClick={handleEnhanceScript}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                        >
                          <Sparkles className="h-3 w-3" strokeWidth={1.75} /> Mejorar guion
                        </button>
                      </div>

                      <textarea
                        rows={4}
                        value={activeReel.script}
                        onChange={(e) => setActiveReel({ ...activeReel, script: e.target.value })}
                        onBlur={() => void persistReel(activeReel)}
                        className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs leading-relaxed"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Motor de voz"
                          value={activeReel.voiceProvider}
                          onChange={(e) =>
                            void persistReel({
                              ...activeReel,
                              voiceProvider: e.target.value as "gemini" | "voicestudio",
                            })
                          }
                          className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
                        >
                          <option value="gemini">Gemini 3.8 TTS</option>
                          <option value="voicestudio">VoiceStudio Local</option>
                        </select>
                        <select
                          aria-label="Voz"
                          value={activeReel.voiceName}
                          onChange={(e) =>
                            void persistReel({ ...activeReel, voiceName: e.target.value })
                          }
                          className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
                        >
                          {GEMINI_VOICES.map((v) => (
                            <option key={v} value={v}>
                              Voz: {v}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        disabled={busyAction !== null}
                        onClick={handleGenerateVoice}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-ink)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
                      >
                        {busyAction === "voice" ? (
                          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                        ) : (
                          <Mic className="h-4 w-4" strokeWidth={1.75} />
                        )}
                        Generar voz + subtítulos exactos
                      </button>
                    </div>

                    <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-sm font-bold">Caption SEO y exportación</h2>
                        <button
                          disabled={busyAction !== null}
                          onClick={handleEnhanceCaption}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                        >
                          <Sparkles className="h-3 w-3" strokeWidth={1.75} /> Mejorar caption
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={activeReel.seoCaption}
                        onChange={(e) => setActiveReel({ ...activeReel, seoCaption: e.target.value })}
                        onBlur={() => void persistReel(activeReel)}
                        className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs leading-relaxed"
                      />
                      <button
                        disabled={activeJob?.status === "rendering" || activeJob?.status === "bundling"}
                        onClick={handleExportReel}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
                      >
                        <Download className="h-4 w-4" strokeWidth={1.75} /> Exportar Reel MP4 (1080×1920)
                      </button>
                    </div>
                  </>
                ) : tool === "posts" && activePost && activeSlide ? (
                  <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-sm font-bold tabular-nums">
                        Editar lámina {activeSlideIdx + 1}
                      </h2>
                      <button
                        disabled={busyAction !== null}
                        onClick={handleEnhanceSlide}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                      >
                        <Sparkles className="h-3 w-3" strokeWidth={1.75} /> Mejorar lámina
                      </button>
                    </div>

                    <input
                      value={activeSlide.eyebrow}
                      onChange={(e) => {
                        const slides = activePost.slides.map((s, idx) =>
                          idx === activeSlideIdx ? { ...s, eyebrow: e.target.value } : s,
                        );
                        setActivePost({ ...activePost, slides });
                      }}
                      onBlur={() => void persistPost(activePost)}
                      className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs font-semibold"
                    />
                    <input
                      value={activeSlide.headline}
                      onChange={(e) => {
                        const slides = activePost.slides.map((s, idx) =>
                          idx === activeSlideIdx ? { ...s, headline: e.target.value } : s,
                        );
                        setActivePost({ ...activePost, slides });
                      }}
                      onBlur={() => void persistPost(activePost)}
                      className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs font-bold"
                    />
                    <textarea
                      rows={2}
                      value={activeSlide.body}
                      onChange={(e) => {
                        const slides = activePost.slides.map((s, idx) =>
                          idx === activeSlideIdx ? { ...s, body: e.target.value } : s,
                        );
                        setActivePost({ ...activePost, slides });
                      }}
                      onBlur={() => void persistPost(activePost)}
                      className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs"
                    />

                    <div className="pt-1">
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-semibold text-[var(--rf-muted)]">
                          Caption del Post
                        </label>
                        <button
                          disabled={busyAction !== null}
                          onClick={handleEnhanceCaption}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                        >
                          <Sparkles className="h-3 w-3" strokeWidth={1.75} /> Mejorar caption
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={activePost.caption}
                        onChange={(e) => setActivePost({ ...activePost, caption: e.target.value })}
                        onBlur={() => void persistPost(activePost)}
                        className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs leading-relaxed"
                      />
                    </div>

                    <button
                      disabled={activeJob?.status === "rendering" || activeJob?.status === "bundling"}
                      onClick={handleExportPost}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
                    >
                      <Download className="h-4 w-4" strokeWidth={1.75} /> Exportar {activePost.slides.length} PNG(s) HD
                    </button>
                  </div>
                ) : null}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
