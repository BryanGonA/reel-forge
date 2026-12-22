import React, { useState } from "react";
import { Player } from "@remotion/player";
import {
  Download,
  Loader2,
  Palette,
  RefreshCw,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { MARKETING_ANGLE_LIST } from "../../../shared/marketing-frameworks.ts";
import type {
  BrandAvatar,
  BrandProfile,
  MarketingAngle,
  StoryProject,
} from "../../../shared/types.ts";
import { StoryArcStill } from "../../../remotion/StoryArcStill.tsx";
import { api, type RenderJob } from "../../api.ts";

interface StoryStudioViewProps {
  brand: BrandProfile;
  stories: StoryProject[];
  activeStory: StoryProject | null;
  avatars: BrandAvatar[];
  onSelectStory: (story: StoryProject) => void;
  onStoryCreated: (story: StoryProject) => void;
  onStoryUpdated: (story: StoryProject) => void;
  onStartJob: (job: RenderJob) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

export const StoryStudioView: React.FC<StoryStudioViewProps> = ({
  brand,
  stories,
  activeStory,
  avatars,
  onSelectStory,
  onStoryCreated,
  onStoryUpdated,
  onStartJob,
  onFeedback,
  onError,
}) => {
  const [frameIdx, setFrameIdx] = useState(0);
  const [topic, setTopic] = useState("");
  const [angle, setAngle] = useState<MarketingAngle>("curiosity-gap");
  const [avatarId, setAvatarId] = useState("");
  const [designPrompt, setDesignPrompt] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const currentFrame = activeStory?.frames[frameIdx] ?? activeStory?.frames[0];

  const handleGenerate = async () => {
    setBusy("generate");
    try {
      const { story } = await api.generateStory({
        brandId: brand.id,
        topic: topic.trim() || brand.tagline || brand.name,
        angle,
        avatarId: avatarId || undefined,
      });
      onStoryCreated(story);
      setFrameIdx(0);
      setTopic("");
      onFeedback(`Secuencia de ${story.frames.length} historias lista.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const persistStory = async (updated: StoryProject) => {
    onStoryUpdated(updated);
    try {
      await api.updateStory(updated.id, updated);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRedesign = async () => {
    if (!activeStory) return;
    setBusy("redesign");
    try {
      const res = await api.redesignArtDirection({
        brandId: brand.id,
        kind: "story",
        projectId: activeStory.id,
        instruction: designPrompt.trim() || undefined,
      });
      if (res.story) onStoryUpdated(res.story);
      setDesignPrompt("");
      onFeedback(`Dirección visual aplicada: ${res.artDirection.styleName}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    if (!activeStory) return;
    setBusy("export");
    try {
      const { job } = await api.startStoryRender(activeStory.id);
      onStartJob(job);
      onFeedback(`Renderizando ${activeStory.frames.length} historias 9:16 PNG HD...`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left column: generator + story list */}
      <div className="space-y-5 lg:col-span-3">
        <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
          <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
            Nueva secuencia de Historias
          </h2>
          <textarea
            rows={3}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Ej. Detrás de cámaras de cómo empacamos pedidos personalizados..."
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs"
          />
          <select
            aria-label="Ángulo de marketing"
            value={angle}
            onChange={(e) => setAngle(e.target.value as MarketingAngle)}
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
          >
            {MARKETING_ANGLE_LIST.map((fw) => (
              <option key={fw.id} value={fw.id}>
                Ángulo: {fw.label}
              </option>
            ))}
          </select>
          {avatars.length > 0 ? (
            <select
              aria-label="Avatar en historias"
              value={avatarId}
              onChange={(e) => setAvatarId(e.target.value)}
              className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
            >
              <option value="">Sin avatar</option>
              {avatars.map((a) => (
                <option key={a.id} value={a.id}>
                  Avatar: {a.name}
                </option>
              ))}
            </select>
          ) : null}
          <button
            disabled={busy !== null}
            onClick={handleGenerate}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
          >
            {busy === "generate" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            Crear arco de 4 Historias
          </button>
        </div>

        <div className="space-y-2 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
          <h3 className="font-display text-sm font-bold text-[var(--rf-ink)]">
            Secuencias guardadas ({stories.length})
          </h3>
          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {stories.map((st) => (
              <button
                key={st.id}
                onClick={() => {
                  onSelectStory(st);
                  setFrameIdx(0);
                }}
                className={`w-full rounded-[10px] border px-3 py-2 text-left text-xs ${
                  activeStory?.id === st.id
                    ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)] font-semibold"
                    : "border-transparent bg-[var(--rf-surface-subtle)] hover:border-[var(--rf-border)]"
                }`}
              >
                <div className="truncate">{st.title}</div>
                <div className="mt-0.5 text-[11px] text-[var(--rf-muted)] tabular-nums">
                  {st.frames.length} pantallas · {st.marketingAngle}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Center Stage */}
      <div className="lg:col-span-5">
        <div className="flex flex-col items-center rounded-[18px] bg-[var(--rf-stage)] px-5 py-6">
          {activeStory && currentFrame ? (
            <div className="flex flex-col items-center space-y-4">
              <div className="overflow-hidden rounded-[24px] bg-[#16131C] shadow-[0_24px_56px_rgba(22,19,28,0.22)]">
                <Player
                  key={`story-player-${activeStory.id}-${frameIdx}`}
                  component={StoryArcStill}
                  inputProps={{
                    id: activeStory.id,
                    brandName: brand.name,
                    handle: brand.instagramHandle || brand.name,
                    storeUrl: brand.websiteUrl.replace(/^https?:\/\//, ""),
                    artDirection: activeStory.artDirection,
                    accentColor: activeStory.artDirection?.accentColor || brand.accentColor,
                    highlightColor: activeStory.artDirection?.highlightColor || brand.highlightColor,
                    frameIndex: frameIdx,
                    totalFrames: activeStory.frames.length,
                    frame: currentFrame,
                  }}
                  durationInFrames={1}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  fps={30}
                  style={{ width: 300, height: 533 }}
                />
              </div>

              <div className="flex flex-wrap justify-center gap-1.5">
                {activeStory.frames.map((f, idx) => (
                  <button
                    key={f.id}
                    onClick={() => setFrameIdx(idx)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                      frameIdx === idx
                        ? "bg-[var(--rf-ink)] text-white"
                        : "border border-[var(--rf-border)] bg-[var(--rf-surface)] text-[var(--rf-muted)]"
                    }`}
                  >
                    {idx + 1} · {f.kind}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-[480px] flex-col items-center justify-center text-center">
              <Smartphone className="h-8 w-8 text-[var(--rf-muted)]" strokeWidth={1.5} />
              <p className="mt-2 font-display text-sm font-bold text-[var(--rf-ink)]">
                Crea tu primera secuencia de Historias
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--rf-muted)]">
                Diseñamos 4 pantallas narrativas con encuesta interactiva, tensión y llamado a responder por DM.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right Inspector */}
      <div className="space-y-5 lg:col-span-4">
        {activeStory && currentFrame ? (
          <>
            <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[var(--rf-accent)]" strokeWidth={1.75} />
                <h2 className="font-display text-sm font-bold">Dirección visual IA</h2>
              </div>
              <div className="flex gap-2">
                <input
                  value={designPrompt}
                  onChange={(e) => setDesignPrompt(e.target.value)}
                  placeholder="Ej. noche editorial, más minimalista..."
                  className="min-w-0 flex-1 rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs"
                />
                <button
                  disabled={busy !== null}
                  onClick={handleRedesign}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-45"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} /> Rediseñar
                </button>
              </div>
            </div>

            <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <h2 className="font-display text-sm font-bold tabular-nums">
                Editar historia {frameIdx + 1} ({currentFrame.kind})
              </h2>
              <input
                value={currentFrame.stepLabel}
                onChange={(e) => {
                  const frames = activeStory.frames.map((f, i) =>
                    i === frameIdx ? { ...f, stepLabel: e.target.value } : f,
                  );
                  onStoryUpdated({ ...activeStory, frames });
                }}
                onBlur={() => void persistStory(activeStory)}
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs font-semibold"
              />
              <input
                value={currentFrame.headline}
                onChange={(e) => {
                  const frames = activeStory.frames.map((f, i) =>
                    i === frameIdx ? { ...f, headline: e.target.value } : f,
                  );
                  onStoryUpdated({ ...activeStory, frames });
                }}
                onBlur={() => void persistStory(activeStory)}
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs font-bold"
              />
              <textarea
                rows={3}
                value={currentFrame.body}
                onChange={(e) => {
                  const frames = activeStory.frames.map((f, i) =>
                    i === frameIdx ? { ...f, body: e.target.value } : f,
                  );
                  onStoryUpdated({ ...activeStory, frames });
                }}
                onBlur={() => void persistStory(activeStory)}
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs"
              />
              {currentFrame.kind === "hook-poll" ? (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={currentFrame.pollOptionA || ""}
                    onChange={(e) => {
                      const frames = activeStory.frames.map((f, i) =>
                        i === frameIdx ? { ...f, pollOptionA: e.target.value } : f,
                      );
                      onStoryUpdated({ ...activeStory, frames });
                    }}
                    onBlur={() => void persistStory(activeStory)}
                    placeholder="Opción A"
                    className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs"
                  />
                  <input
                    value={currentFrame.pollOptionB || ""}
                    onChange={(e) => {
                      const frames = activeStory.frames.map((f, i) =>
                        i === frameIdx ? { ...f, pollOptionB: e.target.value } : f,
                      );
                      onStoryUpdated({ ...activeStory, frames });
                    }}
                    onBlur={() => void persistStory(activeStory)}
                    placeholder="Opción B"
                    className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs"
                  />
                </div>
              ) : null}

              <button
                disabled={busy !== null}
                onClick={handleExport}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} /> Exportar {activeStory.frames.length} Historias PNG HD
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
