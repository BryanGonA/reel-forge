import React, { useEffect, useState } from "react";
import { Player } from "@remotion/player";
import {
  Clapperboard,
  Cpu,
  Download,
  Film,
  FolderUp,
  Loader2,
  Mic,
  Palette,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AI_VIDEO_QUALITY_LIST,
  estimateAiVideoClipCost,
} from "../../../shared/ai-video-pricing.ts";
import { MARKETING_ANGLE_LIST } from "../../../shared/marketing-frameworks.ts";
import type {
  AiVideoQuality,
  AvatarEmotion,
  BrandAvatar,
  BrandProfile,
  MarketingAngle,
  SetupStatus,
  StoryCameraMove,
  StoryFilmAspect,
  StoryFilmProject,
  StoryFilmShot,
  StoryProp3D,
  StoryShotEngine,
} from "../../../shared/types.ts";
import { StoryFilmVideo } from "../../../remotion/StoryFilmVideo.tsx";
import { api, type RenderJob } from "../../api.ts";

const GEMINI_VOICES = ["Zephyr", "Kore", "Leda", "Puck", "Aoede", "Fenrir"];

const ENGINE_LABELS: Record<StoryShotEngine, string> = {
  "avatar-3d": "Avatar 3D ($0)",
  "product-3d": "Producto 3D ($0)",
  "motion-title": "Título Motion ($0)",
  "ai-video": "Video IA · Gemini Omni",
};

const EMOTION_LABELS: Record<AvatarEmotion, string> = {
  excited: "Emocionado",
  confident: "Seguro",
  happy: "Feliz",
  surprised: "Sorprendido",
  thinking: "Pensativo",
};

const CAMERA_LABELS: Record<StoryCameraMove, string> = {
  "dolly-in": "Acercamiento (Dolly-in)",
  "close-up": "Primer plano (Close-up)",
  orbit: "Órbita 3D",
  "hero-sweep": "Barrido cinemático",
  "wide-stage": "Plano general",
};

const PROP_LABELS: Record<StoryProp3D, string> = {
  none: "Sin objeto 3D",
  "gift-box": "Caja de empaque 3D",
  bottle: "Botella con etiqueta 3D",
  "floating-card": "Sticker / Tarjeta 3D",
  "sculta-glb": "Modelo .glb (Sculta)",
};

interface StoryFilmStudioViewProps {
  brand: BrandProfile;
  setupStatus: SetupStatus | null;
  storyFilms: StoryFilmProject[];
  activeFilm: StoryFilmProject | null;
  avatars: BrandAvatar[];
  onSelectFilm: (film: StoryFilmProject) => void;
  onFilmCreated: (film: StoryFilmProject) => void;
  onFilmUpdated: (film: StoryFilmProject) => void;
  onStartJob: (job: RenderJob) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

export const StoryFilmStudioView: React.FC<StoryFilmStudioViewProps> = ({
  brand,
  setupStatus,
  storyFilms,
  activeFilm,
  avatars,
  onSelectFilm,
  onFilmCreated,
  onFilmUpdated,
  onStartJob,
  onFeedback,
  onError,
}) => {
  const [premise, setPremise] = useState("");
  const [aspectRatio, setAspectRatio] = useState<StoryFilmAspect>("9:16");
  const [angle, setAngle] = useState<MarketingAngle>("curiosity-gap");
  const [selectedAvatarId, setSelectedAvatarId] = useState("");
  const [activeShotIdx, setActiveShotIdx] = useState(0);
  const [designPrompt, setDesignPrompt] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setActiveShotIdx(0);
  }, [activeFilm?.id]);

  const activeShot =
    activeFilm?.renderProps.shots[activeShotIdx] ?? activeFilm?.renderProps.shots[0] ?? null;

  const persistFilm = async (updated: StoryFilmProject) => {
    onFilmUpdated(updated);
    try {
      const { storyFilm } = await api.updateStoryFilm(updated.id, updated);
      onFilmUpdated(storyFilm);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleEnhancePremise = async () => {
    setBusy("enhance-premise");
    try {
      const res = await api.enhanceContent({
        brandId: brand.id,
        mode: "prompt",
        inputText: premise,
      });
      setPremise(res.improvedText);
      onFeedback(res.notes || "Premisa narrativa optimizada para tu marca.");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateFilm = async () => {
    setBusy("generate");
    try {
      const { storyFilm } = await api.generateStoryFilm({
        brandId: brand.id,
        premise: premise.trim() || `Historia sobre la experiencia única de ${brand.name}`,
        aspectRatio,
        angle,
        avatarId: selectedAvatarId || undefined,
      });
      onFilmCreated(storyFilm);
      setPremise("");
      setActiveShotIdx(0);
      onFeedback(
        `Video-Historia 3D creada con ${storyFilm.renderProps.shots.length} planos (Shot Routing activo).`,
      );
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const updateActiveShot = (patch: Partial<StoryFilmShot>) => {
    if (!activeFilm || !activeShot) return;
    const nextShots = activeFilm.renderProps.shots.map((s, idx) =>
      idx === activeShotIdx ? { ...s, ...patch } : s,
    );
    const totalDuration = Math.max(
      6,
      Math.min(60, Number(nextShots.reduce((sum, s) => sum + s.durationSeconds, 0).toFixed(2))),
    );
    const fullScript = nextShots
      .map((s) => s.dialogue.trim())
      .filter(Boolean)
      .join(" <short pause> ");
    void persistFilm({
      ...activeFilm,
      fullScript,
      renderProps: {
        ...activeFilm.renderProps,
        durationSeconds: totalDuration,
        shots: nextShots,
      },
    });
  };

  const handleAddShot = () => {
    if (!activeFilm || activeFilm.renderProps.shots.length >= 8) return;
    const nextIdx = activeFilm.renderProps.shots.length + 1;
    const newShot: StoryFilmShot = {
      id: `shot-${Date.now().toString(36)}`,
      title: `Plano ${nextIdx}`,
      engine: "avatar-3d",
      durationSeconds: 4,
      eyebrow: `ESCENA ${nextIdx}`,
      onScreenHeadline: "Nuevo giro de la historia",
      dialogue: "Cuéntale a tu audiencia el detalle que hace inolvidable esta experiencia.",
      emotion: "confident",
      cameraMove: "dolly-in",
      prop3d: "gift-box",
      scultaPipeCode: "",
      aiVideoPrompt: "",
      aiVideoQuality: "720p",
      aiVideoMuted: true,
    };
    const nextShots = [...activeFilm.renderProps.shots, newShot];
    const totalDuration = Math.max(
      6,
      Math.min(60, Number(nextShots.reduce((sum, s) => sum + s.durationSeconds, 0).toFixed(2))),
    );
    setActiveShotIdx(nextShots.length - 1);
    void persistFilm({
      ...activeFilm,
      renderProps: {
        ...activeFilm.renderProps,
        durationSeconds: totalDuration,
        shots: nextShots,
      },
    });
  };

  const handleRemoveShot = (idxToRemove: number) => {
    if (!activeFilm || activeFilm.renderProps.shots.length <= 1) return;
    const nextShots = activeFilm.renderProps.shots.filter((_, idx) => idx !== idxToRemove);
    const totalDuration = Math.max(
      6,
      Math.min(60, Number(nextShots.reduce((sum, s) => sum + s.durationSeconds, 0).toFixed(2))),
    );
    setActiveShotIdx(Math.max(0, Math.min(activeShotIdx, nextShots.length - 1)));
    void persistFilm({
      ...activeFilm,
      renderProps: {
        ...activeFilm.renderProps,
        durationSeconds: totalDuration,
        shots: nextShots,
      },
    });
  };

  const handleRedesign = async () => {
    if (!activeFilm) return;
    setBusy("redesign");
    try {
      const res = await api.redesignArtDirection({
        brandId: brand.id,
        kind: "storyfilm",
        projectId: activeFilm.id,
        instruction: designPrompt.trim() || undefined,
      });
      if (res.storyFilm) onFilmUpdated(res.storyFilm);
      setDesignPrompt("");
      onFeedback(`Dirección visual actualizada: ${res.artDirection.styleName}.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleSynthesizeVoice = async () => {
    if (!activeFilm) return;
    setBusy("voice");
    try {
      const fullScript = activeFilm.renderProps.shots
        .map((s) => s.dialogue.trim())
        .filter(Boolean)
        .join(" <short pause> ");
      const res = await api.synthesizeStoryFilmVoice(activeFilm.id, {
        provider: activeFilm.voiceProvider,
        voiceName: activeFilm.voiceName,
        voiceStyle: activeFilm.voiceStyle,
        script: fullScript || activeFilm.fullScript,
      });
      onFilmUpdated(res.storyFilm);
      onFeedback(
        `Voz, Lip-Sync 3D y subtítulos sincronizados (${res.durationSeconds.toFixed(1)}s · ${res.storyFilm.renderProps.captions.length} palabras).`,
      );
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleCompileShotSculta = async () => {
    if (!activeFilm || !activeShot) return;
    setBusy("sculta");
    try {
      const res = await api.compileShotSculta(
        activeFilm.id,
        activeShot.id,
        activeShot.scultaPipeCode,
      );
      onFilmUpdated(res.storyFilm);
      onFeedback(res.message);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleUploadShotGlb = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !activeFilm || !activeShot) return;
    setBusy("upload-glb");
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "models",
        brandSlug: brand.slug,
      });
      updateActiveShot({ prop3d: "sculta-glb", glbSrc: res.publicUrl });
      onFeedback(`Prop 3D .glb cargado en el plano «${activeShot.title}».`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleUploadShotFrame = async (
    files: FileList | null,
    slot: "first" | "last",
  ) => {
    const file = files?.[0];
    if (!file || !activeFilm || !activeShot) return;
    setBusy(`upload-frame-${slot}`);
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "photos",
        brandSlug: brand.slug,
      });
      if (slot === "first") {
        updateActiveShot({ aiVideoFirstFrameSrc: res.publicUrl });
        onFeedback(`Fotograma inicial cargado (${file.name}).`);
      } else {
        updateActiveShot({ aiVideoLastFrameSrc: res.publicUrl });
        onFeedback(`Fotograma final cargado (${file.name}).`);
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleUploadShotMp4 = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !activeFilm || !activeShot) return;
    setBusy("upload-mp4");
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "videos",
        brandSlug: brand.slug,
      });
      updateActiveShot({ engine: "ai-video", aiVideoSrc: res.publicUrl });
      onFeedback(`Clip .mp4 cargado en el plano «${activeShot.title}» (${file.name}).`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateShotAiVideo = async () => {
    if (!activeFilm || !activeShot) return;
    setBusy("ai-video");
    try {
      const promptToSend =
        activeShot.aiVideoPrompt.trim() ||
        `${activeShot.onScreenHeadline || activeShot.title}. ${activeShot.dialogue}`.trim();
      const res = await api.generateShotVideo(activeFilm.id, {
        shotId: activeShot.id,
        prompt: promptToSend,
        quality: activeShot.aiVideoQuality ?? "720p",
        durationSeconds: activeShot.durationSeconds,
        firstFrameUrl: activeShot.aiVideoFirstFrameSrc || undefined,
        lastFrameUrl: activeShot.aiVideoLastFrameSrc || undefined,
      });
      onFilmUpdated(res.storyFilm);
      onFeedback(res.message);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    if (!activeFilm) return;
    setBusy("export");
    try {
      const { job } = await api.startStoryFilmRender(activeFilm.id);
      onStartJob(job);
      onFeedback(
        `Renderizando Video-Historia 3D MP4 (${activeFilm.aspectRatio}) con WebGL ANGLE...`,
      );
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const isHorizontal = activeFilm?.aspectRatio === "16:9";
  const compWidth = isHorizontal ? 1920 : 1080;
  const compHeight = isHorizontal ? 1080 : 1920;
  const playerW = isHorizontal ? 460 : 316;
  const playerH = isHorizontal ? 259 : 562;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT RAIL: Story Premise + Shot-Routing Generator + Library */}
      <div className="space-y-5 lg:col-span-3">
        <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
              Nueva Video-Historia 3D
            </h2>
            <button
              disabled={busy !== null}
              onClick={handleEnhancePremise}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
            >
              {busy === "enhance-premise" ? (
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
              ) : (
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
              )}
              Mejorar
            </button>
          </div>

          <textarea
            rows={3}
            value={premise}
            onChange={(e) => setPremise(e.target.value)}
            placeholder="Cuenta la premisa de tu historia (ej. Cómo un cliente convirtió su empaque común en un unboxing inolvidable...)"
            className="w-full resize-none rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs leading-relaxed"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAspectRatio("9:16")}
              className={`rounded-[10px] border px-2.5 py-1.5 text-xs font-semibold ${
                aspectRatio === "9:16"
                  ? "border-[var(--rf-ink)] bg-[var(--rf-ink)] text-white"
                  : "border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] text-[var(--rf-muted)]"
              }`}
            >
              9:16 Vertical
            </button>
            <button
              type="button"
              onClick={() => setAspectRatio("16:9")}
              className={`rounded-[10px] border px-2.5 py-1.5 text-xs font-semibold ${
                aspectRatio === "16:9"
                  ? "border-[var(--rf-ink)] bg-[var(--rf-ink)] text-white"
                  : "border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] text-[var(--rf-muted)]"
              }`}
            >
              16:9 YouTube
            </button>
          </div>

          <select
            aria-label="Ángulo narrativo"
            value={angle}
            onChange={(e) => setAngle(e.target.value as MarketingAngle)}
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
          >
            {MARKETING_ANGLE_LIST.map((fw) => (
              <option key={fw.id} value={fw.id}>
                Psicología: {fw.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Avatar 3D protagonista"
            value={selectedAvatarId}
            onChange={(e) => setSelectedAvatarId(e.target.value)}
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
          >
            <option value="">Presentador 3D de marca (automático)</option>
            {avatars.map((av) => (
              <option key={av.id} value={av.id}>
                Avatar 3D: {av.name} ({av.role})
              </option>
            ))}
          </select>

          <button
            disabled={busy !== null}
            onClick={handleGenerateFilm}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
          >
            {busy === "generate" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <Clapperboard className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            Generar Video-Historia 3D
          </button>
        </div>

        <div className="space-y-2 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
          <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
            Historias 3D guardadas ({storyFilms.length})
          </h2>
          {storyFilms.length === 0 ? (
            <p className="text-xs text-[var(--rf-muted)]">
              Crea tu primera Video-Historia 3D con storyboard por planos, avatar 3D expresivo y objetos Sculta.
            </p>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {storyFilms.map((film) => {
                const selected = activeFilm?.id === film.id;
                return (
                  <button
                    key={film.id}
                    onClick={() => onSelectFilm(film)}
                    className={`w-full rounded-[10px] border px-3 py-2 text-left text-xs ${
                      selected
                        ? "border-[var(--rf-ink)] bg-[var(--rf-ink)] text-white"
                        : "border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] text-[var(--rf-ink)] hover:border-[var(--rf-border-strong)]"
                    }`}
                  >
                    <div className="truncate font-semibold">{film.title}</div>
                    <div
                      className={`mt-0.5 text-[10px] ${
                        selected ? "text-white/75" : "text-[var(--rf-muted)]"
                      }`}
                    >
                      {film.aspectRatio} · {film.renderProps.shots.length} planos ·{" "}
                      {film.renderProps.durationSeconds}s
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* CENTER STAGE: Live 3D StoryFilm Player + Shot Routing Storyboard Strip */}
      <div className="flex flex-col items-center lg:col-span-5">
        {activeFilm ? (
          <div className="w-full space-y-4">
            <div className="flex flex-col items-center justify-center rounded-[18px] border border-[var(--rf-border)] bg-[var(--rf-stage)] p-5">
              <div className="overflow-hidden rounded-[20px] shadow-[0_22px_60px_rgba(20,18,16,0.22)] ring-1 ring-black/10">
                <Player
                  key={`${activeFilm.id}-${activeFilm.aspectRatio}-${activeFilm.renderProps.durationSeconds}-${activeFilm.renderProps.shots.length}`}
                  component={StoryFilmVideo}
                  inputProps={activeFilm.renderProps}
                  durationInFrames={Math.max(
                    180,
                    Math.round(activeFilm.renderProps.durationSeconds * activeFilm.renderProps.fps),
                  )}
                  compositionWidth={compWidth}
                  compositionHeight={compHeight}
                  fps={activeFilm.renderProps.fps}
                  controls
                  loop
                  style={{ width: playerW, height: playerH }}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-[var(--rf-muted)]">
                <span>{activeFilm.aspectRatio}</span>
                <span>·</span>
                <span>{activeFilm.renderProps.avatarName}</span>
                <span>·</span>
                <span>{activeFilm.renderProps.durationSeconds}s totales</span>
              </div>
            </div>

            {/* Interactive Storyboard Timeline Strip (Shot Routing) */}
            <div className="rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--rf-ink)]">
                    Storyboard por planos (Shot Routing)
                  </h3>
                  <p className="text-[11px] text-[var(--rf-muted)]">
                    Haz clic en un plano para elegir su motor, emoción 3D, cámara o prop Sculta.
                  </p>
                </div>
                {activeFilm.renderProps.shots.length < 8 ? (
                  <button
                    onClick={handleAddShot}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--rf-ink)]"
                  >
                    <Plus className="h-3 w-3" strokeWidth={1.75} /> Plano
                  </button>
                ) : null}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {activeFilm.renderProps.shots.map((shot, idx) => {
                  const isCurrent = idx === activeShotIdx;
                  return (
                    <button
                      key={shot.id}
                      type="button"
                      onClick={() => setActiveShotIdx(idx)}
                      className={`flex flex-col justify-between rounded-[10px] border p-2.5 text-left ${
                        isCurrent
                          ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)]/50"
                          : "border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] hover:border-[var(--rf-border-strong)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="rounded bg-[var(--rf-ink)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          #{idx + 1}
                        </span>
                        <span className="text-[10px] font-semibold tabular-nums text-[var(--rf-muted)]">
                          {shot.durationSeconds}s
                        </span>
                      </div>
                      <div className="mt-1.5 truncate text-[11px] font-bold text-[var(--rf-ink)]">
                        {shot.title}
                      </div>
                      <div className="mt-1 text-[10px] font-semibold text-[var(--rf-accent)]">
                        {ENGINE_LABELS[shot.engine]}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[420px] w-full flex-col items-center justify-center rounded-[18px] border border-[var(--rf-border)] bg-[var(--rf-stage)] p-8 text-center">
            <Clapperboard className="h-10 w-10 text-[var(--rf-muted)]" strokeWidth={1.5} />
            <h3 className="mt-3 font-display text-base font-bold text-[var(--rf-ink)]">
              Estudio de Video-Historias 3D
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--rf-muted)]">
              Escribe una premisa narrativa a la izquierda para generar un guion por planos con tu avatar 3D actuando con Lip-Sync, cámara dinámica y objetos 3D.
            </p>
          </div>
        )}
      </div>

      {/* RIGHT INSPECTOR: Art Direction + Active Shot Routing + Voice/Lip-Sync + Export */}
      <div className="space-y-4 lg:col-span-4">
        {activeFilm && activeShot ? (
          <>
            {/* AI Art Direction */}
            <div className="space-y-2.5 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold">
                  <Palette className="h-3.5 w-3.5 text-[var(--rf-accent)]" strokeWidth={1.75} />
                  Dirección visual: {activeFilm.renderProps.artDirection?.styleName || "Estudio IA"}
                </span>
                <select
                  aria-label="Cambiar Avatar 3D"
                  value={activeFilm.avatarId || ""}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    void persistFilm({ ...activeFilm, avatarId: nextId || undefined });
                  }}
                  className="max-w-[140px] rounded-full border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-0.5 text-[10px] font-semibold"
                >
                  <option value="">Avatar auto</option>
                  {avatars.map((av) => (
                    <option key={av.id} value={av.id}>
                      {av.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={designPrompt}
                  onChange={(e) => setDesignPrompt(e.target.value)}
                  placeholder="Ej. Más nocturno, cálido Pixar, minimal..."
                  className="min-w-0 flex-1 rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs"
                />
                <button
                  disabled={busy !== null}
                  onClick={handleRedesign}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--rf-ink)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
                >
                  {busy === "redesign" ? (
                    <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                  )}
                  Rediseñar
                </button>
              </div>
            </div>

            {/* Active Shot Editor */}
            <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--rf-ink)]">
                  Plano #{activeShotIdx + 1}: {activeShot.title}
                </h3>
                {activeFilm.renderProps.shots.length > 1 ? (
                  <button
                    onClick={() => handleRemoveShot(activeShotIdx)}
                    aria-label="Eliminar plano"
                    className="rounded-full border border-[var(--rf-border)] p-1 text-[var(--rf-muted)] hover:border-rose-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] font-semibold text-[var(--rf-muted)]">
                  <span>Motor del plano</span>
                  <select
                    value={activeShot.engine}
                    onChange={(e) =>
                      updateActiveShot({ engine: e.target.value as StoryShotEngine })
                    }
                    className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-1.5 text-xs font-semibold text-[var(--rf-ink)]"
                  >
                    {(Object.keys(ENGINE_LABELS) as StoryShotEngine[]).map((k) => (
                      <option key={k} value={k}>
                        {ENGINE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[11px] font-semibold text-[var(--rf-muted)]">
                  <span>Duración (seg)</span>
                  <input
                    type="number"
                    min={2}
                    max={12}
                    step={0.5}
                    value={activeShot.durationSeconds}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        updateActiveShot({ durationSeconds: Math.max(2, Math.min(12, val)) });
                      }
                    }}
                    className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rf-ink)]"
                  />
                </label>
              </div>

              {activeShot.engine === "ai-video" ? (
                /* BYOK AI Video (Gemini Omni 1.2 Flash + First/Last Frame + Cost Estimator + Flow MP4) */
                (() => {
                  const est = estimateAiVideoClipCost({
                    quality: activeShot.aiVideoQuality ?? "720p",
                    durationSeconds: activeShot.durationSeconds,
                    hasTwoKeyframes: Boolean(
                      activeShot.aiVideoFirstFrameSrc && activeShot.aiVideoLastFrameSrc,
                    ),
                  });
                  const localBrandPhotos = brand.sources
                    .filter((s) => s.kind === "local_photo" && s.localPath)
                    .map((s) => ({
                      label: s.title,
                      url: `/workspace-files/${s.localPath}`,
                    }));

                  return (
                    <div className="space-y-2.5 rounded-[12px] border border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--rf-ink)]">
                          <Film className="h-3.5 w-3.5 text-[var(--rf-accent)]" strokeWidth={1.75} />
                          Video IA · Gemini Omni 1.2
                        </span>
                        <span className="rounded-full bg-[var(--rf-accent-soft)] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[var(--rf-accent)]">
                          ~${est.estimatedUsd.toFixed(2)} USD ({est.clampedSeconds}s)
                        </span>
                      </div>

                      <select
                        aria-label="Calidad de Video IA"
                        value={activeShot.aiVideoQuality ?? "720p"}
                        onChange={(e) =>
                          updateActiveShot({ aiVideoQuality: e.target.value as AiVideoQuality })
                        }
                        className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rf-ink)]"
                      >
                        {AI_VIDEO_QUALITY_LIST.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.label}
                          </option>
                        ))}
                      </select>

                      <p className="text-[10px] leading-snug text-[var(--rf-muted)]">
                        Con tus $10/mes de Google AI Pro (AI Studio → Claim monthly credits) te rinde aprox.{" "}
                        <strong className="text-[var(--rf-ink)]">{est.clipsPerTenUsd} planos</strong>{" "}
                        de {est.clampedSeconds}s en {activeShot.aiVideoQuality ?? "720p"}.
                      </p>

                      <label className="block space-y-1 text-[11px] font-semibold text-[var(--rf-muted)]">
                        <span>Prompt visual cinematográfico (cámara, luz, acción)</span>
                        <textarea
                          rows={3}
                          value={activeShot.aiVideoPrompt}
                          onChange={(e) => updateActiveShot({ aiVideoPrompt: e.target.value })}
                          placeholder="Ej. Toma macro cinematográfica de una caja personalizada abriéndose sobre mesa cálida, luz natural lateral, movimiento suave dolly-in, sin texto..."
                          className="w-full rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface)] p-2 text-xs leading-relaxed text-[var(--rf-ink)]"
                        />
                      </label>

                      {/* Start & End Frame controls (Open Higgsfield / Gemini Omni workflow) */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <span className="text-[10px] font-semibold text-[var(--rf-muted)]">
                            Fotograma inicial (opc.)
                          </span>
                          {localBrandPhotos.length > 0 ? (
                            <select
                              aria-label="Fotograma inicial"
                              value={activeShot.aiVideoFirstFrameSrc ?? ""}
                              onChange={(e) =>
                                updateActiveShot({
                                  aiVideoFirstFrameSrc: e.target.value || undefined,
                                })
                              }
                              className="w-full rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2 py-1 text-[10px] font-semibold"
                            >
                              <option value="">Ninguno (Texto → Video)</option>
                              {localBrandPhotos.map((p) => (
                                <option key={p.url} value={p.url}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          ) : null}
                          <label className="flex cursor-pointer items-center justify-center gap-1 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface)] py-1 text-[10px] font-semibold hover:border-[var(--rf-accent)]">
                            <FolderUp className="h-3 w-3" strokeWidth={1.75} />
                            {activeShot.aiVideoFirstFrameSrc ? "Inicio listo ✓" : "Subir inicio"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleUploadShotFrame(e.target.files, "first")}
                            />
                          </label>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[10px] font-semibold text-[var(--rf-muted)]">
                            Fotograma final (opc.)
                          </span>
                          {localBrandPhotos.length > 0 ? (
                            <select
                              aria-label="Fotograma final"
                              value={activeShot.aiVideoLastFrameSrc ?? ""}
                              onChange={(e) =>
                                updateActiveShot({
                                  aiVideoLastFrameSrc: e.target.value || undefined,
                                })
                              }
                              className="w-full rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2 py-1 text-[10px] font-semibold"
                            >
                              <option value="">Ninguno</option>
                              {localBrandPhotos.map((p) => (
                                <option key={p.url} value={p.url}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          ) : null}
                          <label className="flex cursor-pointer items-center justify-center gap-1 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface)] py-1 text-[10px] font-semibold hover:border-[var(--rf-accent)]">
                            <FolderUp className="h-3 w-3" strokeWidth={1.75} />
                            {activeShot.aiVideoLastFrameSrc ? "Final listo ✓" : "Subir final"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleUploadShotFrame(e.target.files, "last")}
                            />
                          </label>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-[11px] font-medium text-[var(--rf-ink)]">
                        <input
                          type="checkbox"
                          checked={activeShot.aiVideoMuted ?? true}
                          onChange={(e) => updateActiveShot({ aiVideoMuted: e.target.checked })}
                        />
                        Silenciar audio del clip (recomendado si usas voz narrada)
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          disabled={busy !== null}
                          onClick={handleGenerateShotAiVideo}
                          className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--rf-accent)] px-3 py-2 text-[11px] font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
                        >
                          {busy === "ai-video" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                          )}
                          Generar Clip IA (~${est.estimatedUsd.toFixed(2)})
                        </button>
                        <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-2.5 py-2 text-[11px] font-semibold hover:border-[var(--rf-ink)]">
                          <FolderUp className="h-3 w-3" strokeWidth={1.75} />
                          .mp4 Flow
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            onChange={(e) => void handleUploadShotMp4(e.target.files)}
                          />
                        </label>
                      </div>

                      {activeShot.aiVideoSrc ? (
                        <div className="text-[10px] font-semibold text-emerald-700">
                          ✓ Clip listo en este plano ({activeShot.aiVideoSrc.split("/").pop()})
                        </div>
                      ) : null}
                    </div>
                  );
                })()
              ) : activeShot.engine !== "motion-title" ? (
                <div className="grid grid-cols-2 gap-2">
                  {activeShot.engine === "avatar-3d" ? (
                    <label className="space-y-1 text-[11px] font-semibold text-[var(--rf-muted)]">
                      <span>Emoción del Avatar</span>
                      <select
                        value={activeShot.emotion}
                        onChange={(e) =>
                          updateActiveShot({ emotion: e.target.value as AvatarEmotion })
                        }
                        className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-1.5 text-xs font-semibold text-[var(--rf-ink)]"
                      >
                        {(Object.keys(EMOTION_LABELS) as AvatarEmotion[]).map((k) => (
                          <option key={k} value={k}>
                            {EMOTION_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <label className="space-y-1 text-[11px] font-semibold text-[var(--rf-muted)]">
                    <span>Cámara 3D</span>
                    <select
                      value={activeShot.cameraMove}
                      onChange={(e) =>
                        updateActiveShot({ cameraMove: e.target.value as StoryCameraMove })
                      }
                      className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-1.5 text-xs font-semibold text-[var(--rf-ink)]"
                    >
                      {(Object.keys(CAMERA_LABELS) as StoryCameraMove[]).map((k) => (
                        <option key={k} value={k}>
                          {CAMERA_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="col-span-2 space-y-1 text-[11px] font-semibold text-[var(--rf-muted)]">
                    <span>Objeto / Prop 3D en escena</span>
                    <select
                      value={activeShot.prop3d}
                      onChange={(e) =>
                        updateActiveShot({ prop3d: e.target.value as StoryProp3D })
                      }
                      className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-1.5 text-xs font-semibold text-[var(--rf-ink)]"
                    >
                      {(Object.keys(PROP_LABELS) as StoryProp3D[]).map((k) => (
                        <option key={k} value={k}>
                          {PROP_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}

              <input
                value={activeShot.onScreenHeadline}
                onChange={(e) => updateActiveShot({ onScreenHeadline: e.target.value })}
                placeholder="Titular en pantalla"
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold"
              />

              <label className="block space-y-1 text-[11px] font-semibold text-[var(--rf-muted)]">
                <span>Diálogo hablado (mueve la boca del Avatar 3D)</span>
                <textarea
                  rows={3}
                  value={activeShot.dialogue}
                  onChange={(e) => updateActiveShot({ dialogue: e.target.value })}
                  className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2 text-xs leading-relaxed text-[var(--rf-ink)]"
                />
              </label>

              {/* Optional Sculta-Pipe / .glb prop compiler for this shot */}
              {activeShot.engine !== "motion-title" &&
              activeShot.engine !== "ai-video" &&
              activeShot.prop3d !== "none" ? (
                <div className="space-y-2 rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[var(--rf-ink)]">
                      Prop 3D Sculta / .glb
                    </span>
                    <span className="text-[10px] font-semibold text-[var(--rf-muted)]">
                      {setupStatus?.scultaInstalled ? "Sculta CLI listo" : "Sculta opcional"}
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={activeShot.scultaPipeCode}
                    onChange={(e) => updateActiveShot({ scultaPipeCode: e.target.value })}
                    placeholder="box(w=90, d=90, h=95) |> fillet(select=vertical_edges, r=8)"
                    className="w-full rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface)] p-2 font-mono text-[10px]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      disabled={busy !== null}
                      onClick={handleCompileShotSculta}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--rf-ink)] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-45"
                    >
                      {busy === "sculta" ? (
                        <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Cpu className="h-3 w-3" strokeWidth={1.75} />
                      )}
                      Compilar Sculta
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--rf-ink)]">
                      <FolderUp className="h-3 w-3" strokeWidth={1.75} />
                      Subir .glb
                      <input
                        type="file"
                        accept=".glb"
                        className="hidden"
                        onChange={(e) => void handleUploadShotGlb(e.target.files)}
                      />
                    </label>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Voice, Lip-Sync & MP4 Export */}
            <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Motor de voz"
                  value={activeFilm.voiceProvider}
                  onChange={(e) =>
                    void persistFilm({
                      ...activeFilm,
                      voiceProvider: e.target.value as "gemini" | "voicestudio",
                    })
                  }
                  className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="gemini">Gemini 3.8 TTS</option>
                  <option value="voicestudio">VoiceStudio Local</option>
                </select>
                <select
                  aria-label="Voz"
                  value={activeFilm.voiceName}
                  onChange={(e) => void persistFilm({ ...activeFilm, voiceName: e.target.value })}
                  className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-1.5 text-xs font-semibold"
                >
                  {GEMINI_VOICES.map((v) => (
                    <option key={v} value={v}>
                      Voz: {v}
                    </option>
                  ))}
                </select>
              </div>

              <button
                disabled={busy !== null}
                onClick={handleSynthesizeVoice}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--rf-ink)] bg-[var(--rf-surface)] px-4 py-2 text-xs font-bold text-[var(--rf-ink)] hover:bg-[var(--rf-ink)] hover:text-white disabled:opacity-45"
              >
                {busy === "voice" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Mic className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                Generar Voz + Lip-Sync 3D + Subtítulos
              </button>

              <button
                disabled={busy !== null}
                onClick={handleExport}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
              >
                {busy === "export" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                Exportar Video-Historia MP4 ({activeFilm.aspectRatio})
              </button>

              {activeFilm.lastRenderedMp4 ? (
                <a
                  href={activeFilm.lastRenderedMp4}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} /> Descargar último MP4
                </a>
              ) : null}
            </div>
          </>
        ) : (
          <div className="rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-5 text-xs text-[var(--rf-muted)]">
            Genera o selecciona una Video-Historia 3D para ajustar los planos del storyboard, emociones del avatar 3D, props Sculta y voz sincronizada.
          </div>
        )}
      </div>
    </div>
  );
};
