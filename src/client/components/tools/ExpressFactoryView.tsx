import React, { useState } from "react";
import {
  ArrowRight,
  Brain,
  Film,
  Layers,
  Loader2,
  Smartphone,
  Sparkles,
  UserCheck,
  Zap,
} from "lucide-react";
import { MARKETING_ANGLE_LIST } from "../../../shared/marketing-frameworks.ts";
import type {
  BrandAvatar,
  BrandProfile,
  MarketingAngle,
  PostProject,
  ReelProject,
  StoryProject,
} from "../../../shared/types.ts";
import { api, type MarketingAdvice } from "../../api.ts";

interface ExpressFactoryViewProps {
  brand: BrandProfile;
  avatars: BrandAvatar[];
  onPackCreated: (pack: {
    reel: ReelProject;
    post: PostProject;
    story: StoryProject;
  }) => void;
  onJumpToTool: (tool: "reels" | "stories" | "posts") => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

export const ExpressFactoryView: React.FC<ExpressFactoryViewProps> = ({
  brand,
  avatars,
  onPackCreated,
  onJumpToTool,
  onFeedback,
  onError,
}) => {
  const [topic, setTopic] = useState("");
  const [angle, setAngle] = useState<MarketingAngle>("loss-aversion");
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [advice, setAdvice] = useState<MarketingAdvice | null>(null);
  const [lastPack, setLastPack] = useState<{
    reel: ReelProject;
    post: PostProject;
    story: StoryProject;
  } | null>(null);

  const handleEnhance = async () => {
    setBusy("enhance");
    try {
      const res = await api.enhanceContent({
        brandId: brand.id,
        mode: "prompt",
        inputText: topic,
      });
      setTopic(res.improvedText);
      onFeedback(res.notes);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleGetAdvice = async () => {
    setBusy("advice");
    try {
      const res = await api.getMarketingAdvice({
        brandId: brand.id,
        topic: topic.trim() || brand.tagline || brand.name,
        angle,
      });
      setAdvice(res.advice);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleGeneratePack = async () => {
    setBusy("pack");
    try {
      const pack = await api.generateExpressPack({
        brandId: brand.id,
        topic: topic.trim() || brand.tagline || brand.name,
        angle,
        avatarId: selectedAvatarId || undefined,
      });
      setAdvice(pack.advice);
      setLastPack({ reel: pack.reel, post: pack.post, story: pack.story });
      onPackCreated({ reel: pack.reel, post: pack.post, story: pack.story });
      onFeedback("Pack completo creado: 1 Reel 9:16 + 1 Carrusel 4:5 + 1 Secuencia de Historias.");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--rf-ink)]">
            Fábrica Express & Psicología de Marketing
          </h1>
          <p className="mt-1 text-sm text-[var(--rf-muted)]">
            Aplica frameworks probados de <em>Marketing Psychology</em> para producir en lote un Reel, un Carrusel y una secuencia de Historias desde una sola idea.
          </p>
        </div>
      </div>

      {/* Psychological Angle Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
            1. Elige el ángulo psicológico de conversión
          </h2>
          <button
            disabled={busy !== null}
            onClick={handleGetAdvice}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-3 py-1 text-xs font-semibold text-[var(--rf-ink)] hover:border-[var(--rf-ink)] disabled:opacity-45"
          >
            {busy === "advice" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <Brain className="h-3.5 w-3.5 text-[var(--rf-accent)]" strokeWidth={1.75} />
            )}
            Pedir consejo estratégico
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {MARKETING_ANGLE_LIST.map((fw) => {
            const active = angle === fw.id;
            return (
              <button
                key={fw.id}
                onClick={() => setAngle(fw.id)}
                className={`rounded-[12px] border p-3.5 text-left ${
                  active
                    ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)]"
                    : "border-[var(--rf-border)] bg-[var(--rf-surface)] hover:border-[var(--rf-border-strong)]"
                }`}
              >
                <div className="text-xs font-bold text-[var(--rf-ink)]">{fw.label}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--rf-muted)]">
                  {fw.shortDesc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Brief Composer + Persistent Avatar Attachment + Batch Trigger */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
              2. Tema, producto o campaña
            </h2>
            <button
              disabled={busy !== null}
              onClick={handleEnhance}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
            >
              {busy === "enhance" ? (
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
              ) : (
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
              )}
              Mejorar brief con IA
            </button>
          </div>

          <textarea
            rows={4}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={`Ej. Lanzamiento de etiquetas personalizadas para emprendedores de ${brand.name}...`}
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-3 text-xs leading-relaxed"
          />

          {avatars.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <UserCheck className="h-4 w-4 text-[var(--rf-muted)]" strokeWidth={1.75} />
              <label className="text-xs font-semibold text-[var(--rf-muted)]">
                Avatar persistente:
              </label>
              <select
                value={selectedAvatarId}
                onChange={(e) => setSelectedAvatarId(e.target.value)}
                className="rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="">Sin avatar en pantalla</option>
                {avatars.map((av) => (
                  <option key={av.id} value={av.id}>
                    {av.name} ({av.role})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <button
            disabled={busy !== null}
            onClick={handleGeneratePack}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-5 py-3 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
          >
            {busy === "pack" ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <Zap className="h-4 w-4" strokeWidth={1.75} />
            )}
            Generar Pack Completo (Reel + Carrusel + Historias)
          </button>
        </div>

        {/* Marketing Psychology Advisor Output */}
        <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-[var(--rf-accent)]" strokeWidth={1.75} />
            <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
              Consejo de Marketing IA
            </h2>
          </div>

          {advice ? (
            <div className="space-y-2.5 text-xs leading-relaxed">
              <div className="rounded-[10px] bg-[var(--rf-surface-subtle)] p-3">
                <div className="font-bold text-[var(--rf-ink)]">{advice.angleLabel}</div>
                <p className="mt-1 text-[var(--rf-muted)]">{advice.whyItWorks}</p>
              </div>
              <div>
                <span className="font-bold text-[var(--rf-ink)]">Gancho sugerido: </span>
                <span className="text-[var(--rf-muted)]">«{advice.recommendedHook}»</span>
              </div>
              <div>
                <span className="font-bold text-[var(--rf-ink)]">Secuencia de historias: </span>
                <span className="text-[var(--rf-muted)]">{advice.storyTip}</span>
              </div>
              <div className="rounded-[10px] border border-amber-500/25 bg-amber-50/70 p-2.5 text-[11px] text-amber-950">
                <span className="font-bold">Evita este error: </span>
                {advice.avoidMistake}
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--rf-muted)]">
              Selecciona un ángulo psicológico y pulsa «Pedir consejo estratégico» o «Generar Pack Completo» para ver el razonamiento detrás de cada gancho y cómo disparar respuestas por DM.
            </p>
          )}
        </div>
      </div>

      {/* Freshly Generated Pack Quick-Launch */}
      {lastPack ? (
        <div className="grid gap-3 md:grid-cols-3">
          {[
            {
              title: lastPack.reel.title,
              meta: `Reel 9:16 · ${lastPack.reel.renderProps.artDirection?.styleName ?? "IA"}`,
              icon: Film,
              target: "reels" as const,
            },
            {
              title: lastPack.story.title,
              meta: `Historias 9:16 · ${lastPack.story.frames.length} pantallas`,
              icon: Smartphone,
              target: "stories" as const,
            },
            {
              title: lastPack.post.title,
              meta: `Carrusel ${lastPack.post.format} · ${lastPack.post.slides.length} láminas`,
              icon: Layers,
              target: "posts" as const,
            },
          ].map((item) => (
            <button
              key={item.target}
              onClick={() => onJumpToTool(item.target)}
              className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4 text-left hover:border-[var(--rf-accent)]"
            >
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--rf-accent)]">
                  <item.icon className="h-3.5 w-3.5" strokeWidth={1.75} /> {item.meta}
                </div>
                <div className="mt-1 truncate text-xs font-bold text-[var(--rf-ink)]">
                  {item.title}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--rf-muted)]" strokeWidth={1.75} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};
