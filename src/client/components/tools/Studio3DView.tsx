import React, { useState } from "react";
import { Player } from "@remotion/player";
import {
  Box,
  Cpu,
  Download,
  FolderUp,
  Loader2,
  Sparkles,
} from "lucide-react";
import type {
  BrandProfile,
  Scene3DPreset,
  Scene3DProject,
  SetupStatus,
} from "../../../shared/types.ts";
import { Scene3DVideo } from "../../../remotion/Scene3DVideo.tsx";
import { api, type RenderJob } from "../../api.ts";

const PRESET_OPTIONS: Array<{ id: Scene3DPreset; label: string }> = [
  { id: "bottle-label", label: "Botella con etiqueta 3D" },
  { id: "gift-box", label: "Caja de empaque 3D" },
  { id: "floating-card", label: "Sticker / Tarjeta 3D" },
  { id: "pedestal-showcase", label: "Pedestal exhibidor 3D" },
  { id: "custom-glb", label: "Modelo .glb (Sculta / Spline)" },
];

interface Studio3DViewProps {
  brand: BrandProfile;
  setupStatus: SetupStatus | null;
  scenes: Scene3DProject[];
  activeScene: Scene3DProject | null;
  onSelectScene: (scene: Scene3DProject) => void;
  onSceneCreated: (scene: Scene3DProject) => void;
  onSceneUpdated: (scene: Scene3DProject) => void;
  onStartJob: (job: RenderJob) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

export const Studio3DView: React.FC<Studio3DViewProps> = ({
  brand,
  setupStatus,
  scenes,
  activeScene,
  onSelectScene,
  onSceneCreated,
  onSceneUpdated,
  onStartJob,
  onFeedback,
  onError,
}) => {
  const [prompt, setPrompt] = useState("");
  const [preset, setPreset] = useState<Scene3DPreset>("bottle-label");
  const [busy, setBusy] = useState<string | null>(null);

  const handleGenerate = async () => {
    setBusy("generate");
    try {
      const { scene } = await api.generateScene3D({
        brandId: brand.id,
        prompt: prompt.trim() || `Empaque 3D de ${brand.name}`,
        preset,
      });
      onSceneCreated(scene);
      setPrompt("");
      onFeedback(`Escena 3D «${scene.title}» creada con Three.js + receta Sculta-Pipe.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const persistScene = async (updated: Scene3DProject) => {
    onSceneUpdated(updated);
    try {
      await api.updateScene3D(updated.id, updated);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleUploadGlb = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy("upload-glb");
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "models",
        brandSlug: brand.slug,
      });
      if (activeScene) {
        await persistScene({
          ...activeScene,
          renderProps: {
            ...activeScene.renderProps,
            preset: "custom-glb",
            glbSrc: res.publicUrl,
          },
        });
      } else {
        const { scene } = await api.generateScene3D({
          brandId: brand.id,
          prompt: file.name.replace(/\.glb$/i, ""),
          preset: "custom-glb",
          glbSrc: res.publicUrl,
        });
        onSceneCreated(scene);
      }
      onFeedback(`Modelo 3D .glb cargado en el escenario (${file.name}).`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleCompileSculta = async () => {
    if (!activeScene) return;
    setBusy("sculta");
    try {
      const res = await api.compileSculta(activeScene.id, activeScene.scultaPipeCode);
      onSceneUpdated(res.scene);
      onFeedback(res.message);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    if (!activeScene) return;
    setBusy("export");
    try {
      const { job } = await api.startScene3DRender(activeScene.id);
      onStartJob(job);
      onFeedback("Renderizando video 3D MP4 (1080×1920) con WebGL ANGLE...");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left rail: 3D creator + .glb upload + library */}
      <div className="space-y-5 lg:col-span-3">
        <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
              Crear escena 3D liviana
            </h2>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                setupStatus?.scultaInstalled
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-[var(--rf-surface-subtle)] text-[var(--rf-muted)]"
              }`}
            >
              {setupStatus?.scultaInstalled ? "Sculta CLI ✓" : "Three.js activo"}
            </span>
          </div>

          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ej. Botella minimalista con etiqueta personalizada girando 360°..."
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs"
          />

          <select
            aria-label="Tipo de objeto 3D"
            value={preset}
            onChange={(e) => setPreset(e.target.value as Scene3DPreset)}
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
          >
            {PRESET_OPTIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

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
            Generar escena 3D + Sculta
          </button>

          <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] py-2 text-xs font-semibold text-[var(--rf-ink)] hover:border-[var(--rf-accent)]">
            <FolderUp className="h-3.5 w-3.5" strokeWidth={1.75} /> Subir archivo .glb (Sculta / Spline)
            <input
              type="file"
              accept=".glb"
              className="hidden"
              onChange={(e) => void handleUploadGlb(e.target.files)}
            />
          </label>
        </div>

        <div className="space-y-2 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
          <h3 className="font-display text-sm font-bold">Escenas 3D ({scenes.length})</h3>
          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {scenes.map((sc) => (
              <button
                key={sc.id}
                onClick={() => onSelectScene(sc)}
                className={`w-full rounded-[10px] border px-3 py-2 text-left text-xs ${
                  activeScene?.id === sc.id
                    ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)] font-semibold"
                    : "border-transparent bg-[var(--rf-surface-subtle)] hover:border-[var(--rf-border)]"
                }`}
              >
                <div className="truncate">{sc.title}</div>
                <div className="mt-0.5 text-[11px] text-[var(--rf-muted)]">
                  {sc.renderProps.preset} · {sc.renderProps.cameraMotion}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Center 3D Live Stage */}
      <div className="lg:col-span-5">
        <div className="flex flex-col items-center rounded-[18px] bg-[var(--rf-stage)] px-5 py-6">
          {activeScene ? (
            <div className="overflow-hidden rounded-[24px] bg-[#16131C] shadow-[0_24px_56px_rgba(22,19,28,0.22)]">
              <Player
                key={`scene3d-player-${activeScene.id}-${activeScene.renderProps.preset}-${activeScene.renderProps.glbSrc ?? ""}`}
                component={Scene3DVideo}
                inputProps={activeScene.renderProps}
                durationInFrames={Math.round(
                  activeScene.renderProps.durationSeconds * activeScene.renderProps.fps,
                )}
                compositionWidth={1080}
                compositionHeight={1920}
                fps={activeScene.renderProps.fps}
                controls
                loop
                style={{ width: 324, height: 576 }}
              />
            </div>
          ) : (
            <div className="flex h-[520px] flex-col items-center justify-center text-center">
              <Box className="h-8 w-8 text-[var(--rf-muted)]" strokeWidth={1.5} />
              <p className="mt-2 font-display text-sm font-bold text-[var(--rf-ink)]">
                Estudio 3D sin instalar Blender
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--rf-muted)]">
                Genera mockups 3D animados con Three.js o compila geometría .glb ultraliviana (~0.8 MB) con Sculta de wrong-nebula.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right Inspector: 3D controls + Sculta-Pipe Bridge */}
      <div className="space-y-5 lg:col-span-4">
        {activeScene ? (
          <>
            <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <h2 className="font-display text-sm font-bold">Escenario, cámara e iluminación</h2>
              <input
                value={activeScene.renderProps.headline}
                onChange={(e) =>
                  onSceneUpdated({
                    ...activeScene,
                    renderProps: { ...activeScene.renderProps, headline: e.target.value },
                  })
                }
                onBlur={() => void persistScene(activeScene)}
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs font-bold"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Objeto 3D"
                  value={activeScene.renderProps.preset}
                  onChange={(e) =>
                    void persistScene({
                      ...activeScene,
                      renderProps: {
                        ...activeScene.renderProps,
                        preset: e.target.value as Scene3DPreset,
                      },
                    })
                  }
                  className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
                >
                  {PRESET_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Movimiento de cámara"
                  value={activeScene.renderProps.cameraMotion}
                  onChange={(e) =>
                    void persistScene({
                      ...activeScene,
                      renderProps: {
                        ...activeScene.renderProps,
                        cameraMotion: e.target.value as "orbit-360" | "hero-sweep" | "float-tilt",
                      },
                    })
                  }
                  className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="orbit-360">Órbita 360°</option>
                  <option value="hero-sweep">Barrido Hero</option>
                  <option value="float-tilt">Flotante suave</option>
                </select>
              </div>
              <select
                aria-label="Iluminación"
                value={activeScene.renderProps.lightingMood}
                onChange={(e) =>
                  void persistScene({
                    ...activeScene,
                    renderProps: {
                      ...activeScene.renderProps,
                      lightingMood: e.target.value as "studio-soft" | "dramatic-rim" | "warm-sunset",
                    },
                  })
                }
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
              >
                <option value="studio-soft">Iluminación: Estudio suave</option>
                <option value="dramatic-rim">Iluminación: Contraluz dramático</option>
                <option value="warm-sunset">Iluminación: Atardecer cálido</option>
              </select>

              <button
                disabled={busy !== null}
                onClick={handleExport}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} /> Exportar Video 3D MP4 (9:16)
              </button>
            </div>

            {/* Sculta-Pipe (wrong-nebula/sculta) Optional Bridge */}
            <div className="space-y-2.5 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold">
                  <Cpu className="h-4 w-4 text-[var(--rf-accent)]" strokeWidth={1.75} />
                  Sculta-Pipe (wrong-nebula/sculta)
                </h3>
              </div>
              <textarea
                rows={4}
                value={activeScene.scultaPipeCode}
                onChange={(e) =>
                  onSceneUpdated({ ...activeScene, scultaPipeCode: e.target.value })
                }
                onBlur={() => void persistScene(activeScene)}
                className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[#16131C] p-3 font-mono text-[11px] leading-relaxed text-[#FAF8F5]"
              />
              <button
                disabled={busy !== null}
                onClick={handleCompileSculta}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
              >
                {busy === "sculta" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                Compilar a .glb con Sculta CLI
              </button>
              {!setupStatus?.scultaInstalled ? (
                <p className="text-[11px] leading-relaxed text-[var(--rf-muted)]">
                  Opcional: instala Sculta (~0.8 MB) en tu terminal con{" "}
                  <code className="rounded bg-[var(--rf-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
                    npm i -g sculta-3d
                  </code>{" "}
                  para compilar modelos .glb desde texto.
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
