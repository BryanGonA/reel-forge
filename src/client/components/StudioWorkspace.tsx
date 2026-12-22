import React, { useEffect, useState } from "react";
import { Player } from "@remotion/player";
import {
  CheckCircle2,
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
  Sparkles,
  Wand2,
} from "lucide-react";
import { deriveBrandArtDirection } from "../../shared/art-direction.ts";
import type {
  ArtDirection,
  BrandProfile,
  PostFormat,
  PostProject,
  ReelProject,
  SetupStatus,
} from "../../shared/types.ts";
import { SocialPostStill } from "../../remotion/SocialPostStill.tsx";
import { ViralRetentionReel } from "../../remotion/ViralRetentionReel.tsx";
import { api, type RenderJob } from "../api.ts";

const GEMINI_VOICES = ["Zephyr", "Kore", "Leda", "Puck", "Aoede", "Fenrir"];

const FONT_MOOD_LABELS: Record<ArtDirection["fontMood"], string> = {
  playful: "Fredoka · Creativa",
  editorial: "Fraunces · Editorial",
  modern: "Bricolage · Moderna",
  bold: "Syne · Impacto",
};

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
  const [mode, setMode] = useState<"reels" | "posts">("reels");
  const [reels, setReels] = useState<ReelProject[]>([]);
  const [posts, setPosts] = useState<PostProject[]>([]);
  const [activeReel, setActiveReel] = useState<ReelProject | null>(null);
  const [activePost, setActivePost] = useState<PostProject | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const [newTopic, setNewTopic] = useState("");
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
        const [rRes, pRes] = await Promise.all([
          api.listReels(activeBrand.id),
          api.listPosts(activeBrand.id),
        ]);
        if (cancelled) return;
        setReels(rRes.reels);
        setPosts(pRes.posts);
        setActiveReel(rRes.reels[0] ?? null);
        setActivePost(pRes.posts[0] ?? null);
        setActiveSlideIdx(0);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeBrand.id]);

  // Poll active background render job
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
            const [rRes, pRes] = await Promise.all([
              api.listReels(activeBrand.id),
              api.listPosts(activeBrand.id),
            ]);
            setReels(rRes.reels);
            setPosts(pRes.posts);
            if (job.kind === "reel") {
              const found = rRes.reels.find((r) => r.id === job.projectId);
              if (found) setActiveReel(found);
            } else {
              const found = pRes.posts.find((p) => p.id === job.projectId);
              if (found) setActivePost(found);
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
        const { source } = await api.uploadLocalFile({
          file,
          category,
          brandId: activeBrand.id,
          brandSlug: activeBrand.slug,
        });
        added.push(source);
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
      setFeedback(res.notes || "Brief optimizado con la identidad de tu marca.");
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
      });
      setReels((prev) => [reel, ...prev]);
      setActiveReel(reel);
      setMode("reels");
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
      });
      setPosts((prev) => [post, ...prev]);
      setActivePost(post);
      setActiveSlideIdx(0);
      setMode("posts");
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
      setMode("posts");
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
    const projectId = mode === "reels" ? activeReel?.id : activePost?.id;
    if (!projectId) return;
    setBusyAction("redesign");
    setError(null);
    try {
      const res = await api.redesignArtDirection({
        brandId: activeBrand.id,
        kind: mode === "reels" ? "reel" : "post",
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
      if (mode === "reels" && activeReel) {
        const res = await api.enhanceContent({
          brandId: activeBrand.id,
          mode: "caption",
          inputText: activeReel.seoCaption || activeReel.title,
        });
        await persistReel({ ...activeReel, seoCaption: res.improvedText });
        setFeedback(res.notes || "Caption SEO optimizado con IA.");
      } else if (mode === "posts" && activePost) {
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
    (mode === "reels" ? activeReel?.renderProps.artDirection : activePost?.artDirection) ??
    deriveBrandArtDirection(activeBrand, mode === "reels");

  return (
    <div className="min-h-[100dvh] bg-[var(--rf-ground)] text-[var(--rf-ink)]">
      {/* Top Studio Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--rf-border)] bg-[var(--rf-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--rf-ink)] font-display text-sm font-bold text-white">
              RF
            </div>
            <div>
              <div className="font-display text-base font-bold leading-tight">ReelForge</div>
              <div className="text-[11px] font-medium text-[var(--rf-muted)]">
                Estudio creativo local
              </div>
            </div>

            <div className="ml-2 h-5 w-px bg-[var(--rf-border)]" />

            <select
              aria-label="Seleccionar marca"
              value={activeBrand.id}
              onChange={(e) => {
                const found = brands.find((b) => b.id === e.target.value);
                if (found) onSelectBrand(found);
              }}
              className="rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-1.5 text-sm font-semibold text-[var(--rf-ink)] hover:border-[var(--rf-border-strong)]"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <button
              onClick={onOpenWizard}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--rf-ink)] hover:bg-[var(--rf-surface-subtle)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} /> Nueva marca
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Formato de contenido"
              className="flex rounded-full border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-1"
            >
              <button
                role="tab"
                aria-selected={mode === "reels"}
                onClick={() => setMode("reels")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold tabular-nums ${
                  mode === "reels"
                    ? "bg-[var(--rf-ink)] text-white"
                    : "text-[var(--rf-muted)] hover:text-[var(--rf-ink)]"
                }`}
              >
                <Film className="h-3.5 w-3.5" strokeWidth={1.75} /> Reels 9:16 ({reels.length})
              </button>
              <button
                role="tab"
                aria-selected={mode === "posts"}
                onClick={() => setMode("posts")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold tabular-nums ${
                  mode === "posts"
                    ? "bg-[var(--rf-ink)] text-white"
                    : "text-[var(--rf-muted)] hover:text-[var(--rf-ink)]"
                }`}
              >
                <Layers className="h-3.5 w-3.5" strokeWidth={1.75} /> Posts y Carruseles ({posts.length})
              </button>
            </div>

            <button
              onClick={onOpenWizard}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rf-border)] bg-[var(--rf-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--rf-muted)] hover:text-[var(--rf-ink)]"
              title="Configurar API y extras"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  setupStatus?.geminiConfigured ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{setupStatus?.geminiConfigured ? "Gemini conectado" : "Conectar API"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Alerts & Live Render Progress */}
      {(feedback || error || activeJob) ? (
        <div className="mx-auto max-w-[1440px] space-y-2 px-5 pt-4">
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
                  Exportación ({activeJob.kind === "reel" ? "Reel MP4" : "Post PNG"}) · {activeJob.status}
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

      {/* Main 3-Column Operate Workspace */}
      <main className="mx-auto grid max-w-[1440px] gap-6 px-5 py-6 lg:grid-cols-12">
        {/* LEFT RAIL: Create + AI Prompt Enhancer + Sources + Library */}
        <section className="space-y-5 lg:col-span-3">
          {/* Brief & AI Generator */}
          <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
                Crear pieza con IA
              </h2>
              <button
                disabled={busyAction !== null}
                onClick={handleEnhancePrompt}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                title="Mejora tu idea usando la identidad de marca y tu API conectada"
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
              placeholder="Describe una idea breve (ej. etiquetas para botellas en eventos) y pulsa «Mejorar idea» o genera directo..."
              className="w-full resize-none rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs leading-relaxed text-[var(--rf-ink)] placeholder:text-[var(--rf-muted)]/75"
            />

            <div className="space-y-2">
              <button
                disabled={busyAction !== null}
                onClick={handleGenerateReel}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] active:scale-[0.99] disabled:opacity-45"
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
                aria-label="Extraer contenido de URL"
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
                  className="flex cursor-pointer items-center justify-center gap-1 rounded-[10px] border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] py-1.5 text-[11px] font-semibold text-[var(--rf-ink)] hover:border-[var(--rf-accent)] hover:text-[var(--rf-accent)]"
                >
                  <FolderUp className="h-3 w-3" strokeWidth={1.75} /> {u.label}
                  <input
                    type="file"
                    multiple
                    accept={u.accept}
                    className="hidden"
                    onChange={(e) => handleQuickUpload(e.target.files, u.cat)}
                  />
                </label>
              ))}
            </div>

            {activeBrand.sources.length > 0 ? (
              <div className="max-h-36 space-y-1.5 overflow-y-auto">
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
            ) : (
              <p className="text-[11px] leading-relaxed text-[var(--rf-muted)]">
                Sube fotos o clips reales de tus productos para que la IA los integre en el escenario.
              </p>
            )}
          </div>

          {/* Project Library */}
          <div className="space-y-2.5 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
            <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
              {mode === "reels" ? "Tus Reels" : "Tus Posts y Carruseles"}
            </h2>
            <div className="max-h-56 space-y-1.5 overflow-y-auto">
              {mode === "reels"
                ? reels.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => setActiveReel(r)}
                      className={`w-full rounded-[10px] border px-3 py-2 text-left text-xs ${
                        activeReel?.id === r.id
                          ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)] font-semibold text-[var(--rf-ink)]"
                          : "border-transparent bg-[var(--rf-surface-subtle)] text-[var(--rf-ink)] hover:border-[var(--rf-border)]"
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
                          ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)] font-semibold text-[var(--rf-ink)]"
                          : "border-transparent bg-[var(--rf-surface-subtle)] text-[var(--rf-ink)] hover:border-[var(--rf-border)]"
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

        {/* CENTER GALLERY STAGE: Artwork leads, chrome recedes */}
        <section className="flex flex-col items-center lg:col-span-5">
          <div className="flex w-full flex-col items-center rounded-[18px] bg-[var(--rf-stage)] px-5 py-6">
            {mode === "reels" && activeReel ? (
              <div className="flex w-full flex-col items-center space-y-4">
                <div className="overflow-hidden rounded-[24px] bg-[#16131C] shadow-[0_24px_56px_rgba(22,19,28,0.22)]">
                  <Player
                    key={`reel-player-${activeReel.id}`}
                    component={ViralRetentionReel}
                    inputProps={{ ...activeReel.renderProps, showSafeZone }}
                    durationInFrames={Math.max(
                      180,
                      Math.round(activeReel.renderProps.durationSeconds * activeReel.renderProps.fps),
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--rf-ink)] hover:bg-[var(--rf-surface-subtle)] disabled:opacity-45"
                  >
                    <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} /> Convertir a Post
                  </button>
                </div>
              </div>
            ) : mode === "posts" && activePost && activeSlide ? (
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

                {/* Slide Selector */}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {activePost.slides.map((s, idx) => (
                    <button
                      key={s.id}
                      onClick={() => setActiveSlideIdx(idx)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                        activeSlideIdx === idx
                          ? "bg-[var(--rf-ink)] text-white"
                          : "border border-[var(--rf-border)] bg-[var(--rf-surface)] text-[var(--rf-muted)] hover:text-[var(--rf-ink)]"
                      }`}
                    >
                      {idx + 1} · {s.role}
                    </button>
                  ))}
                </div>

                {/* Format Switcher */}
                <div className="flex items-center gap-2">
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
              </div>
            ) : (
              <div className="flex h-[480px] w-full flex-col items-center justify-center text-center">
                <p className="font-display text-base font-bold text-[var(--rf-ink)]">
                  Tu escenario está listo
                </p>
                <p className="mt-1 max-w-xs text-xs text-[var(--rf-muted)]">
                  Escribe una idea a la izquierda y genera un Reel o Carrusel adaptado automáticamente a {activeBrand.name}.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT INSPECTOR: AI Art Direction + Copy Enhancer + Voice + Export */}
        <section className="space-y-5 lg:col-span-4">
          {/* SIGNATURE MOVE: AI-Driven Brand Art Direction (replaces 4 rigid background buttons) */}
          <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[var(--rf-accent)]" strokeWidth={1.75} />
                <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
                  Dirección visual IA
                </h2>
              </div>
              <span className="rounded-full bg-[var(--rf-surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rf-muted)]">
                {FONT_MOOD_LABELS[currentArtDirection.fontMood]}
              </span>
            </div>

            <div className="rounded-[10px] bg-[var(--rf-surface-subtle)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--rf-ink)]">
                  {currentArtDirection.styleName}
                </span>
                <div className="flex items-center gap-1" aria-label="Paleta generada por IA">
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
                placeholder="Ej. tono noche editorial, más minimalista, cálido artesanal..."
                className="flex-1 rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs"
              />
              <button
                disabled={busyAction !== null || (mode === "reels" ? !activeReel : !activePost)}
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

          {mode === "reels" && activeReel ? (
            <>
              {/* Script & Expressive Voiceover */}
              <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                <div className="flex items-center justify-between">
                  <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[var(--rf-ink)]">
                    <Mic className="h-4 w-4 text-[var(--rf-accent)]" strokeWidth={1.75} />
                    Guion y voz expresiva
                  </h2>
                  <button
                    disabled={busyAction !== null}
                    onClick={handleEnhanceScript}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                  >
                    {busyAction === "enhance-script" ? (
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                    )}
                    Mejorar guion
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
                    onChange={(e) => void persistReel({ ...activeReel, voiceName: e.target.value })}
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

              {/* Caption SEO & MP4 Export */}
              <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
                    Caption SEO y exportación
                  </h2>
                  <button
                    disabled={busyAction !== null}
                    onClick={handleEnhanceCaption}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                  >
                    {busyAction === "enhance-caption" ? (
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                    )}
                    Mejorar caption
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

                {activeReel.lastRenderedMp4 ? (
                  <a
                    href={activeReel.lastRenderedMp4}
                    download
                    className="block text-center text-xs font-semibold text-[var(--rf-accent)] hover:underline"
                  >
                    Descargar último MP4 renderizado
                  </a>
                ) : null}
              </div>
            </>
          ) : mode === "posts" && activePost && activeSlide ? (
            <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[var(--rf-ink)] tabular-nums">
                  Editar lámina {activeSlideIdx + 1}
                </h2>
                <button
                  disabled={busyAction !== null}
                  onClick={handleEnhanceSlide}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
                >
                  {busyAction === "enhance-slide" ? (
                    <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                  )}
                  Mejorar lámina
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
                placeholder="Etiqueta corta"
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
                placeholder="Titular principal"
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
                placeholder="Texto de apoyo"
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs"
              />
              <input
                value={activeSlide.priceLabel || ""}
                onChange={(e) => {
                  const slides = activePost.slides.map((s, idx) =>
                    idx === activeSlideIdx ? { ...s, priceLabel: e.target.value || undefined } : s,
                  );
                  setActivePost({ ...activePost, slides });
                }}
                onBlur={() => void persistPost(activePost)}
                placeholder="Precio opcional (ej. $45.000 COP)"
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs"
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
                    {busyAction === "enhance-caption" ? (
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                    )}
                    Mejorar caption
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

              {activePost.renderedPngs.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activePost.renderedPngs.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      download
                      className="rounded-full border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--rf-accent)]"
                    >
                      PNG {idx + 1}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
};
