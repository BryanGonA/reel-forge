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
  Plus,
  Settings,
  Shield,
  Sparkles,
  Wand2,
} from "lucide-react";
import type {
  BackgroundTheme,
  BrandProfile,
  PostFormat,
  PostProject,
  ReelProject,
  SetupStatus,
} from "../../shared/types.ts";
import { SocialPostStill } from "../../remotion/SocialPostStill.tsx";
import { ViralRetentionReel } from "../../remotion/ViralRetentionReel.tsx";
import { api, type RenderJob } from "../api.ts";

const BACKGROUND_OPTIONS: Array<{ id: BackgroundTheme; label: string; desc: string }> = [
  { id: "studio-paper", label: "Papel Estudio", desc: "Cuadrícula crema luminosa" },
  { id: "color-blocks", label: "Bloques Pop", desc: "Cambia de color por corte" },
  { id: "sunlit-mesh", label: "Malla Solar", desc: "Gradiente pastel limpio" },
  { id: "real-video", label: "Video Real", desc: "Usa tu clip local de fondo" },
];

const GEMINI_VOICES = ["Zephyr", "Kore", "Leda", "Puck", "Aoede", "Fenrir"];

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
            setFeedback("¡Exportación lista para descargar y publicar!");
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
      const updated = { ...activeBrand, sources: [source, ...activeBrand.sources] };
      onBrandUpdated(updated);
      setQuickUrl("");
      setFeedback(`Recurso agregado desde web: ${source.title}`);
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
      setFeedback(`Subido(s) ${added.length} archivo(s) a ${category}.`);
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
        backgroundTheme: activeReel?.renderProps.backgroundTheme ?? activeBrand.defaultBackground,
      });
      setReels((prev) => [reel, ...prev]);
      setActiveReel(reel);
      setMode("reels");
      setNewTopic("");
      setFeedback("Guion viral en loop generado. Ahora genera la voz o ajusta el fondo en vivo.");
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
        format: "4:5",
        slideCount,
        backgroundTheme: activeBrand.defaultBackground,
      });
      setPosts((prev) => [post, ...prev]);
      setActivePost(post);
      setActiveSlideIdx(0);
      setMode("posts");
      setNewTopic("");
      setFeedback(slideCount > 1 ? "Carrusel creado." : "Post individual creado.");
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
        format: "4:5",
        singleSlideOnly,
      });
      setPosts((prev) => [post, ...prev]);
      setActivePost(post);
      setActiveSlideIdx(0);
      setMode("posts");
      setFeedback(
        singleSlideOnly
          ? "Post creado directamente desde tu Reel."
          : `Carrusel de ${post.slides.length} láminas creado desde tu Reel.`,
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
        `¡Voz generada (${durationSeconds}s) y ${reel.renderProps.captions.length} subtítulos sincronizados! Dale Play en el preview.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenderReel = async () => {
    if (!activeReel) return;
    setError(null);
    setFeedback(null);
    try {
      const { job } = await api.startReelRender(activeReel.id);
      setActiveJob(job);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRenderPost = async () => {
    if (!activePost) return;
    setError(null);
    setFeedback(null);
    try {
      const { job } = await api.startPostRender(activePost.id);
      setActiveJob(job);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const activeSlide = activePost?.slides[activeSlideIdx] ?? activePost?.slides[0] ?? null;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2]">
      {/* Top Studio Bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#18141F]/10 bg-white/95 px-5 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF3B6B] font-black text-white shadow-xs">
            RF
          </div>
          <div>
            <div className="font-display text-lg font-bold leading-none">ReelForge</div>
            <div className="text-[11px] font-semibold text-[#6B6178]">Estudio Local de Reels y Posts</div>
          </div>

          <select
            value={activeBrand.id}
            onChange={(e) => {
              const found = brands.find((b) => b.id === e.target.value);
              if (found) onSelectBrand(found);
            }}
            className="ml-2 rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] px-3 py-1.5 text-sm font-bold"
          >
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            onClick={onOpenWizard}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18141F] bg-[#FFE600] px-3 py-1.5 text-xs font-extrabold text-[#18141F] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> Nueva Marca (Wizard IA)
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-[#FAF7F2] p-1 border border-[#18141F]/10">
            <button
              onClick={() => setMode("reels")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                mode === "reels" ? "bg-[#18141F] text-white" : "text-[#6B6178]"
              }`}
            >
              <Film className="h-3.5 w-3.5" /> Reels 9:16 ({reels.length})
            </button>
            <button
              onClick={() => setMode("posts")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                mode === "posts" ? "bg-[#18141F] text-white" : "text-[#6B6178]"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Posts / Carruseles ({posts.length})
            </button>
          </div>

          <button
            onClick={onOpenWizard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#18141F]/15 bg-white px-3 py-1.5 text-xs font-bold hover:bg-[#FAF7F2]"
          >
            <Settings className="h-3.5 w-3.5" />
            {setupStatus?.geminiConfigured ? "API OK" : "Configurar API"}
          </button>
        </div>
      </header>

      {feedback ? (
        <div className="mx-5 mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
          {feedback}
        </div>
      ) : null}
      {error ? (
        <div className="mx-5 mt-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-900">
          {error}
        </div>
      ) : null}

      {/* 3-Column Studio Grid */}
      <main className="grid flex-1 grid-cols-1 gap-5 p-5 lg:grid-cols-12">
        {/* LEFT COLUMN: Generator + Brand Sources + Projects */}
        <section className="space-y-4 lg:col-span-3">
          {/* Quick AI Content Generator */}
          <div className="rounded-2xl border border-[#18141F]/10 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-extrabold">
              <Sparkles className="h-4 w-4 text-[#FF3B6B]" /> Crear contenido nuevo
            </div>
            <textarea
              rows={2}
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Ej. Empaques que duplican el valor percibido, promo fin de semana..."
              className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={busyAction !== null}
                onClick={handleGenerateReel}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF3B6B] px-3 py-2 text-xs font-extrabold text-white hover:opacity-95 disabled:opacity-40"
              >
                {busyAction === "generate-reel" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                Nuevo Reel IA
              </button>
              <button
                disabled={busyAction !== null}
                onClick={() => handleGeneratePost(4)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18141F] px-3 py-2 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-40"
              >
                <Layers className="h-3.5 w-3.5" /> Carrusel (4)
              </button>
            </div>
            <button
              disabled={busyAction !== null}
              onClick={() => handleGeneratePost(1)}
              className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] px-3 py-1.5 text-xs font-bold hover:bg-[#EFEAE0]"
            >
              + Post individual (1 imagen)
            </button>
          </div>

          {/* Quick Source Ingest */}
          <div className="rounded-2xl border border-[#18141F]/10 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wide text-[#6B6178]">
                Fuentes de {activeBrand.name} ({activeBrand.sources.length})
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.target.value)}
                placeholder="Pegar URL web / producto..."
                className="min-w-0 flex-1 rounded-lg border border-[#18141F]/15 px-2.5 py-1.5 text-xs"
              />
              <button
                disabled={busyAction !== null || !quickUrl.trim()}
                onClick={handleQuickIngestWeb}
                className="rounded-lg bg-[#18141F] px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"
              >
                <Globe className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { cat: "videos", label: "+ Video", accept: "video/*" },
                  { cat: "photos", label: "+ Foto", accept: "image/*" },
                  { cat: "music", label: "+ Audio", accept: "audio/*" },
                ] as const
              ).map((u) => (
                <label
                  key={u.cat}
                  className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-dashed border-[#18141F]/25 bg-[#FAF7F2] py-1.5 text-[11px] font-bold hover:border-[#FF3B6B]"
                >
                  <FolderUp className="h-3 w-3" /> {u.label}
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
            <div className="max-h-40 space-y-1.5 overflow-y-auto">
              {activeBrand.sources.map((src) => (
                <div
                  key={src.id}
                  className="flex items-center gap-2 rounded-lg bg-[#FAF7F2] px-2 py-1.5 text-xs"
                >
                  {src.images[0] ? (
                    <img src={src.images[0]} alt="" className="h-7 w-7 rounded object-cover" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-[#6B6178]" />
                  )}
                  <span className="truncate font-semibold">{src.title}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Project Switcher List */}
          <div className="rounded-2xl border border-[#18141F]/10 bg-white p-4 shadow-xs space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wide text-[#6B6178]">
              {mode === "reels" ? "Tus Reels" : "Tus Posts y Carruseles"}
            </div>
            <div className="max-h-56 space-y-1.5 overflow-y-auto">
              {mode === "reels"
                ? reels.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => setActiveReel(r)}
                      className={`w-full rounded-xl border px-3 py-2 text-left text-xs transition ${
                        activeReel?.id === r.id
                          ? "border-[#FF3B6B] bg-[#FFF2F5] font-bold"
                          : "border-transparent bg-[#FAF7F2] hover:border-[#18141F]/15"
                      }`}
                    >
                      <div className="truncate">{r.title}</div>
                      <div className="text-[10px] text-[#6B6178]">
                        {r.renderProps.backgroundTheme} · {r.renderProps.durationSeconds}s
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
                      className={`w-full rounded-xl border px-3 py-2 text-left text-xs transition ${
                        activePost?.id === p.id
                          ? "border-[#FF3B6B] bg-[#FFF2F5] font-bold"
                          : "border-transparent bg-[#FAF7F2] hover:border-[#18141F]/15"
                      }`}
                    >
                      <div className="truncate">{p.title}</div>
                      <div className="text-[10px] text-[#6B6178]">
                        {p.format} · {p.slides.length} lámina(s)
                      </div>
                    </button>
                  ))}
            </div>
          </div>
        </section>

        {/* CENTER COLUMN: LIVE INTERACTIVE PREVIEW */}
        <section className="flex flex-col items-center lg:col-span-5">
          {mode === "reels" && activeReel ? (
            <div className="flex w-full flex-col items-center space-y-3">
              <div className="overflow-hidden rounded-[28px] border-4 border-[#18141F] bg-[#18141F] shadow-xl">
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
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                    showSafeZone
                      ? "border-sky-500 bg-sky-50 text-sky-900"
                      : "border-[#18141F]/15 bg-white"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" /> Zona segura 9:16
                </button>
                <button
                  disabled={busyAction !== null}
                  onClick={() => handleConvertReelToPost(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18141F] bg-[#FFE600] px-3.5 py-1.5 text-xs font-extrabold text-[#18141F]"
                >
                  <Layers className="h-3.5 w-3.5" /> Convertir a Carrusel
                </button>
                <button
                  disabled={busyAction !== null}
                  onClick={() => handleConvertReelToPost(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#18141F]/20 bg-white px-3 py-1.5 text-xs font-bold hover:bg-[#FAF7F2]"
                >
                  <ImageIcon className="h-3.5 w-3.5" /> Convertir a Post
                </button>
              </div>
            </div>
          ) : mode === "posts" && activePost && activeSlide ? (
            <div className="flex w-full flex-col items-center space-y-3">
              <div className="overflow-hidden rounded-[24px] border-4 border-[#18141F] bg-white shadow-xl">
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

              {/* Slide selector pills */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {activePost.slides.map((s, idx) => (
                  <button
                    key={s.id}
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold ${
                      idx === activeSlideIdx
                        ? "border-[#18141F] bg-[#FFE600] text-[#18141F]"
                        : "border-[#18141F]/10 bg-white text-[#6B6178]"
                    }`}
                  >
                    Lámina {idx + 1} ({s.role})
                  </button>
                ))}
                <select
                  value={activePost.format}
                  onChange={(e) =>
                    void persistPost({ ...activePost, format: e.target.value as PostFormat })
                  }
                  className="rounded-xl border border-[#18141F]/15 bg-white px-2.5 py-1.5 text-xs font-bold"
                >
                  <option value="4:5">Vertical 4:5 (1080×1350)</option>
                  <option value="1:1">Cuadrado 1:1 (1080×1080)</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#18141F]/20 bg-white p-10 text-center text-sm text-[#6B6178]">
              Crea tu primer Reel o Post desde el panel izquierdo.
            </div>
          )}

          {/* Render Progress & Download Box */}
          {activeJob ? (
            <div className="mt-4 w-full max-w-md rounded-2xl border-2 border-[#18141F]/15 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>
                  {activeJob.status === "done"
                    ? "Exportación completada"
                    : activeJob.status === "error"
                      ? "Error al exportar"
                      : `Renderizando (${activeJob.status})...`}
                </span>
                <span>{activeJob.progress}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#FAF7F2]">
                <div
                  className={`h-full transition-all ${
                    activeJob.status === "error" ? "bg-rose-500" : "bg-[#FF3B6B]"
                  }`}
                  style={{ width: `${activeJob.progress}%` }}
                />
              </div>
              {activeJob.error ? (
                <div className="mt-2 text-xs text-rose-700">{activeJob.error}</div>
              ) : null}
              {activeJob.outputs.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {activeJob.outputs.map((out, i) => (
                    <a
                      key={out}
                      href={out}
                      download
                      className="inline-flex items-center gap-1 rounded-lg bg-[#18141F] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Download className="h-3.5 w-3.5" /> Descargar #{i + 1}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* RIGHT COLUMN: Background Switcher, Voice, Beats/Slides Editor & Export */}
        <section className="space-y-4 lg:col-span-4">
          {/* 4 Dynamic Background Switcher */}
          <div className="rounded-2xl border border-[#18141F]/10 bg-white p-4 shadow-xs">
            <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-[#6B6178]">
              Estilo de Fondo (cambia al instante)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {BACKGROUND_OPTIONS.map((opt) => {
                const currentBg =
                  mode === "reels"
                    ? activeReel?.renderProps.backgroundTheme
                    : activePost?.backgroundTheme;
                const selected = currentBg === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      if (mode === "reels" && activeReel) {
                        void persistReel({
                          ...activeReel,
                          renderProps: {
                            ...activeReel.renderProps,
                            backgroundTheme: opt.id,
                          },
                        });
                      } else if (mode === "posts" && activePost) {
                        void persistPost({ ...activePost, backgroundTheme: opt.id });
                      }
                    }}
                    className={`rounded-xl border-2 p-2.5 text-left transition ${
                      selected
                        ? "border-[#FF3B6B] bg-[#FFF2F5]"
                        : "border-[#18141F]/10 bg-[#FAF7F2] hover:border-[#18141F]/30"
                    }`}
                  >
                    <div className="text-xs font-extrabold">{opt.label}</div>
                    <div className="text-[10px] text-[#6B6178]">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === "reels" && activeReel ? (
            <>
              {/* Voice & Script Box */}
              <div className="rounded-2xl border border-[#18141F]/10 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#6B6178]">
                    <Mic className="h-3.5 w-3.5 text-[#FF3B6B]" /> Guion y Voz Expresiva
                  </span>
                  {activeReel.renderProps.voiceoverSrc ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Voz lista
                    </span>
                  ) : null}
                </div>

                <textarea
                  rows={4}
                  value={activeReel.script}
                  onChange={(e) => setActiveReel({ ...activeReel, script: e.target.value })}
                  onBlur={() => void persistReel(activeReel)}
                  className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] p-2.5 text-xs leading-relaxed"
                />

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={activeReel.voiceProvider}
                    onChange={(e) =>
                      void persistReel({
                        ...activeReel,
                        voiceProvider: e.target.value as "gemini" | "voicestudio",
                      })
                    }
                    className="rounded-xl border border-[#18141F]/15 bg-white px-2.5 py-2 text-xs font-bold"
                  >
                    <option value="gemini">Gemini 3.8 TTS (Nube)</option>
                    <option value="voicestudio">VoiceStudio (Local)</option>
                  </select>

                  {activeReel.voiceProvider === "gemini" ? (
                    <select
                      value={activeReel.voiceName}
                      onChange={(e) =>
                        void persistReel({ ...activeReel, voiceName: e.target.value })
                      }
                      className="rounded-xl border border-[#18141F]/15 bg-white px-2.5 py-2 text-xs font-bold"
                    >
                      {GEMINI_VOICES.map((v) => (
                        <option key={v} value={v}>
                          Voz: {v}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={activeReel.voiceName}
                      onChange={(e) =>
                        setActiveReel({ ...activeReel, voiceName: e.target.value })
                      }
                      onBlur={() => void persistReel(activeReel)}
                      placeholder="Nombre voz clonada"
                      className="rounded-xl border border-[#18141F]/15 px-2.5 py-2 text-xs font-bold"
                    />
                  )}
                </div>

                <button
                  disabled={busyAction !== null}
                  onClick={handleGenerateVoice}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#18141F] py-2.5 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-40"
                >
                  {busyAction === "voice" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                  Generar Voz + Subtítulos Exactos
                </button>
              </div>

              {/* Hook & Export */}
              <div className="rounded-2xl border border-[#18141F]/10 bg-white p-4 shadow-xs space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wide text-[#6B6178]">
                  Caption SEO & Exportación MP4
                </div>
                <textarea
                  rows={3}
                  value={activeReel.seoCaption}
                  onChange={(e) => setActiveReel({ ...activeReel, seoCaption: e.target.value })}
                  onBlur={() => void persistReel(activeReel)}
                  className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] p-2.5 text-xs"
                />
                <button
                  disabled={activeJob?.status === "rendering" || activeJob?.status === "bundling"}
                  onClick={handleRenderReel}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF3B6B] py-3 text-sm font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-40"
                >
                  <Download className="h-4 w-4" /> Exportar Reel MP4 (1080×1920)
                </button>
                {activeReel.lastRenderedMp4 ? (
                  <a
                    href={activeReel.lastRenderedMp4}
                    download
                    className="block text-center text-xs font-bold text-[#FF3B6B] underline"
                  >
                    Descargar último MP4 renderizado
                  </a>
                ) : null}
              </div>
            </>
          ) : null}

          {mode === "posts" && activePost && activeSlide ? (
            <div className="rounded-2xl border border-[#18141F]/10 bg-white p-4 shadow-xs space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wide text-[#6B6178]">
                Editar Lámina {activeSlideIdx + 1}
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
                placeholder="Etiqueta superior"
                className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] px-3 py-2 text-xs font-bold"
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
                className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] px-3 py-2 text-sm font-bold"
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
                className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                value={activeSlide.priceLabel ?? ""}
                onChange={(e) => {
                  const slides = activePost.slides.map((s, idx) =>
                    idx === activeSlideIdx
                      ? { ...s, priceLabel: e.target.value || undefined }
                      : s,
                  );
                  setActivePost({ ...activePost, slides });
                }}
                onBlur={() => void persistPost(activePost)}
                placeholder="Precio opcional (ej. $45.000 COP)"
                className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] px-3 py-2 text-xs"
              />

              <div className="pt-1">
                <div className="mb-1 text-xs font-bold text-[#6B6178]">Caption del Post</div>
                <textarea
                  rows={3}
                  value={activePost.caption}
                  onChange={(e) => setActivePost({ ...activePost, caption: e.target.value })}
                  onBlur={() => void persistPost(activePost)}
                  className="w-full rounded-xl border border-[#18141F]/15 bg-[#FAF7F2] p-2.5 text-xs"
                />
              </div>

              <button
                disabled={activeJob?.status === "rendering" || activeJob?.status === "bundling"}
                onClick={handleRenderPost}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF3B6B] py-3 text-sm font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-40"
              >
                <Download className="h-4 w-4" /> Exportar {activePost.slides.length} PNG(s) HD
              </button>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
};
