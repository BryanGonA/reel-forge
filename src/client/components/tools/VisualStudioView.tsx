import React, { useState } from "react";
import {
  Download,
  Film,
  FolderUp,
  Image as ImageIcon,
  Loader2,
  Play,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  AI_VIDEO_QUALITY_LIST,
  estimateAiVideoClipCost,
} from "../../../shared/ai-video-pricing.ts";
import {
  CINEMA_CAMERA_PRESETS,
  VISUAL_STYLE_LIST,
} from "../../../shared/visual-styles.ts";
import type {
  AiVideoQuality,
  BrandAvatar,
  BrandProfile,
  StoryFilmAspect,
  VisualAsset,
  VisualAssetAspect,
  VisualStylePreset,
} from "../../../shared/types.ts";
import { api } from "../../api.ts";

interface VisualStudioViewProps {
  brand: BrandProfile;
  avatars: BrandAvatar[];
  visuals: VisualAsset[];
  onVisualCreated: (asset: VisualAsset) => void;
  onVisualDeleted: (id: string) => void;
  onBrandUpdated: (brand: BrandProfile) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

export const VisualStudioView: React.FC<VisualStudioViewProps> = ({
  brand,
  avatars,
  visuals,
  onVisualCreated,
  onVisualDeleted,
  onBrandUpdated,
  onFeedback,
  onError,
}) => {
  const [mode, setMode] = useState<"image" | "video">("image");
  const [prompt, setPrompt] = useState("");
  const [stylePreset, setStylePreset] = useState<VisualStylePreset>("product-3d-octane");
  const [imageAspect, setImageAspect] = useState<VisualAssetAspect>("9:16");
  const [transparentBg, setTransparentBg] = useState(false);
  const [refImageUrl, setRefImageUrl] = useState("");

  // Cinema Video mode state (Gemini Omni 1.2 Flash BYOK)
  const [videoAspect, setVideoAspect] = useState<StoryFilmAspect>("9:16");
  const [videoQuality, setVideoQuality] = useState<AiVideoQuality>("720p");
  const [videoDuration, setVideoDuration] = useState(5);
  const [firstFrameUrl, setFirstFrameUrl] = useState("");
  const [lastFrameUrl, setLastFrameUrl] = useState("");

  const [busy, setBusy] = useState<string | null>(null);

  const localImages: Array<{ label: string; url: string }> = [
    ...visuals
      .filter((v) => v.kind === "image")
      .map((v) => ({ label: `Galería IA: ${v.title.slice(0, 32)}`, url: v.url })),
    ...avatars
      .filter((a) => a.referenceImageUrl)
      .map((a) => ({ label: `Avatar: ${a.name}`, url: a.referenceImageUrl })),
    ...brand.sources
      .filter((s) => s.kind === "local_photo" && s.localPath)
      .map((s) => ({ label: `Foto: ${s.title.slice(0, 32)}`, url: `/workspace-files/${s.localPath}` })),
  ];

  const videoEstimate = estimateAiVideoClipCost({
    quality: videoQuality,
    durationSeconds: videoDuration,
    hasTwoKeyframes: Boolean(firstFrameUrl && lastFrameUrl),
  });

  const handleEnhancePrompt = async () => {
    setBusy("enhance");
    try {
      const res = await api.enhanceContent({
        brandId: brand.id,
        mode: "prompt",
        inputText: prompt,
      });
      setPrompt(res.improvedText);
      onFeedback("Prompt enriquecido con la identidad visual de tu marca.");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleUploadLocalImage = async (
    files: FileList | null,
    target: "ref" | "first" | "last",
  ) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(`upload-${target}`);
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "photos",
        brandId: brand.id,
        brandSlug: brand.slug,
      });
      if (res.source) {
        onBrandUpdated({ ...brand, sources: [res.source, ...brand.sources] });
      }
      if (target === "ref") setRefImageUrl(res.publicUrl);
      if (target === "first") setFirstFrameUrl(res.publicUrl);
      if (target === "last") setLastFrameUrl(res.publicUrl);
      onFeedback(`Imagen cargada (${file.name}).`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateImage = async () => {
    if (!prompt.trim()) {
      onError("Describe la escena, producto o personaje 2D/3D que quieres crear.");
      return;
    }
    setBusy("gen-image");
    try {
      const res = await api.generateVisualImage({
        brandId: brand.id,
        prompt: prompt.trim(),
        stylePreset,
        aspectRatio: imageAspect,
        transparentBackground: transparentBg || stylePreset === "sticker-cutout",
        referenceImageUrls: refImageUrl ? [refImageUrl] : [],
        addToBrandPhotos: true,
      });
      onVisualCreated(res.asset);
      onFeedback(res.message);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateVideo = async () => {
    if (!prompt.trim()) {
      onError("Describe el movimiento de cámara y acción para generar el clip de Video Cine IA.");
      return;
    }
    setBusy("gen-video");
    try {
      const res = await api.generateVisualVideo({
        brandId: brand.id,
        prompt: prompt.trim(),
        aspectRatio: videoAspect,
        quality: videoQuality,
        durationSeconds: videoDuration,
        firstFrameUrl: firstFrameUrl || undefined,
        lastFrameUrl: lastFrameUrl || undefined,
      });
      onVisualCreated(res.asset);
      onFeedback(res.message);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    setBusy(`del-${assetId}`);
    try {
      await api.deleteVisualAsset(assetId);
      onVisualDeleted(assetId);
      onFeedback("Visual eliminado de tu galería.");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleAnimateFromGallery = (asset: VisualAsset) => {
    setMode("video");
    setFirstFrameUrl(asset.url);
    if (!prompt.trim()) {
      setPrompt(
        `Smooth cinematic camera push-in animating this scene for ${brand.name}, rich lighting, tactile realism.`,
      );
    }
    onFeedback("Imagen cargada como Fotograma Inicial en Video Cine IA.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--rf-ink)]">
            Estudio Visual IA (2D · Render 3D · Video Cine)
          </h1>
          <p className="mt-1 text-sm text-[var(--rf-muted)]">
            Flujo BYOK estilo Higgsfield directo con tu API de Google: genera renders 2D/3D fotorrealistas con <strong>Nano Banana 3</strong> (incluso PNG transparentes) y anímalos a video con <strong>Gemini Omni 1.2 Flash</strong> usando fotograma inicial y final.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[var(--rf-border)] bg-[var(--rf-surface)] p-1">
          <button
            type="button"
            onClick={() => setMode("image")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${
              mode === "image"
                ? "bg-[var(--rf-ink)] text-white"
                : "text-[var(--rf-muted)] hover:text-[var(--rf-ink)]"
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
            Imagen 2D / Render 3D
          </button>
          <button
            type="button"
            onClick={() => setMode("video")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${
              mode === "video"
                ? "bg-[var(--rf-ink)] text-white"
                : "text-[var(--rf-muted)] hover:text-[var(--rf-ink)]"
            }`}
          >
            <Film className="h-3.5 w-3.5" strokeWidth={1.75} />
            Video Cine IA
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT COMPOSER (Higgsfield-style unified prompt & camera/style controls) */}
        <section className="space-y-4 rounded-[16px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
              {mode === "image"
                ? "Composer 2D / 3D · Nano Banana 3 (2K)"
                : "Composer Video Cine · Gemini Omni 1.2"}
            </h2>
            <button
              disabled={busy !== null}
              onClick={handleEnhancePrompt}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--rf-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-accent)] hover:bg-[var(--rf-accent)] hover:text-white disabled:opacity-45"
            >
              {busy === "enhance" ? (
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
              ) : (
                <Wand2 className="h-3 w-3" strokeWidth={1.75} />
              )}
              Mejorar prompt
            </button>
          </div>

          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              mode === "image"
                ? `Describe tu visual 2D o render 3D (ej. Empaque de lujo de ${brand.name} rodeado de stickers holográficos flotando sobre piedra travertino, luz cálida de estudio...)`
                : `Describe la toma cinematográfica (ej. Cámara macro acercándose a unas manos abriendo un pedido de ${brand.name}, destellos sutiles en los stickers, luz cálida...)`
            }
            className="w-full resize-none rounded-[12px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-3 text-xs leading-relaxed text-[var(--rf-ink)]"
          />

          {mode === "image" ? (
            <>
              {/* Style Presets (Higgsfield-inspired visual directors) */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--rf-muted)]">
                  Dirección artística (2D / 3D)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {VISUAL_STYLE_LIST.map((preset) => {
                    const active = stylePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setStylePreset(preset.id);
                          setTransparentBg(Boolean(preset.defaultTransparent));
                        }}
                        className={`rounded-[12px] border p-2.5 text-left ${
                          active
                            ? "border-[var(--rf-accent)] bg-[var(--rf-accent-soft)]/50"
                            : "border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] hover:border-[var(--rf-border-strong)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold text-[var(--rf-accent)]">
                            {preset.badge}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-bold leading-snug text-[var(--rf-ink)]">
                          {preset.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Aspect Ratio & Transparent PNG */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--rf-muted)]">
                  Formato
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {(["9:16", "4:5", "1:1", "16:9"] as VisualAssetAspect[]).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => setImageAspect(ar)}
                      className={`rounded-[10px] border py-1.5 text-xs font-bold ${
                        imageAspect === ar
                          ? "border-[var(--rf-ink)] bg-[var(--rf-ink)] text-white"
                          : "border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] text-[var(--rf-muted)]"
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[var(--rf-ink)]">
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                  />
                  Fondo transparente PNG Alpha (ideal para stickers y objetos 3D)
                </label>
              </div>

              {/* Optional Reference Image (Product / Avatar Consistency) */}
              <div className="space-y-1.5 rounded-[12px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--rf-ink)]">
                    Referencia visual (producto o avatar)
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-2.5 py-0.5 text-[10px] font-semibold hover:border-[var(--rf-ink)]">
                    <FolderUp className="h-3 w-3" strokeWidth={1.75} />
                    Subir foto
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadLocalImage(e.target.files, "ref")}
                    />
                  </label>
                </div>
                <select
                  aria-label="Imagen de referencia"
                  value={refImageUrl}
                  onChange={(e) => setRefImageUrl(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">Sin referencia (desde cero)</option>
                  {localImages.map((img) => (
                    <option key={img.url} value={img.url}>
                      {img.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                disabled={busy !== null}
                onClick={handleGenerateImage}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
              >
                {busy === "gen-image" ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                )}
                Generar Visual 2D/3D en 2K (~$0.04 USD)
              </button>
            </>
          ) : (
            <>
              {/* Cinema Camera Presets (Higgsfield-style motion chips) */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--rf-muted)]">
                  Movimiento de cámara (1 clic)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CINEMA_CAMERA_PRESETS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() =>
                        setPrompt((prev) =>
                          prev.trim()
                            ? `${prev.trim()}. ${cam.promptHint}.`
                            : `${cam.promptHint} showcasing ${brand.name}.`,
                        )
                      }
                      className="rounded-full border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--rf-ink)] hover:border-[var(--rf-accent)] hover:text-[var(--rf-accent)]"
                    >
                      + {cam.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Start / End Frame (Signature Higgsfield transition control) */}
              <div className="grid grid-cols-2 gap-2.5 rounded-[12px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[var(--rf-ink)]">
                    Fotograma inicial
                  </span>
                  <select
                    aria-label="Fotograma inicial"
                    value={firstFrameUrl}
                    onChange={(e) => setFirstFrameUrl(e.target.value)}
                    className="w-full rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2 py-1 text-[11px] font-semibold"
                  >
                    <option value="">Texto → Video</option>
                    {localImages.map((img) => (
                      <option key={img.url} value={img.url}>
                        {img.label}
                      </option>
                    ))}
                  </select>
                  <label className="flex cursor-pointer items-center justify-center gap-1 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface)] py-1 text-[10px] font-semibold hover:border-[var(--rf-accent)]">
                    <FolderUp className="h-3 w-3" strokeWidth={1.75} /> Subir inicio
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadLocalImage(e.target.files, "first")}
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[var(--rf-ink)]">
                    Fotograma final (opc.)
                  </span>
                  <select
                    aria-label="Fotograma final"
                    value={lastFrameUrl}
                    onChange={(e) => setLastFrameUrl(e.target.value)}
                    className="w-full rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2 py-1 text-[11px] font-semibold"
                  >
                    <option value="">Ninguno</option>
                    {localImages.map((img) => (
                      <option key={img.url} value={img.url}>
                        {img.label}
                      </option>
                    ))}
                  </select>
                  <label className="flex cursor-pointer items-center justify-center gap-1 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface)] py-1 text-[10px] font-semibold hover:border-[var(--rf-accent)]">
                    <FolderUp className="h-3 w-3" strokeWidth={1.75} /> Subir final
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadLocalImage(e.target.files, "last")}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Formato de video"
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value as StoryFilmAspect)}
                  className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="9:16">9:16 Vertical</option>
                  <option value="16:9">16:9 YouTube</option>
                </select>

                <input
                  type="number"
                  min={3}
                  max={firstFrameUrl && lastFrameUrl ? 10 : 15}
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(Math.max(3, Math.min(15, Number(e.target.value) || 5)))}
                  aria-label="Duración en segundos"
                  className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold"
                />

                <select
                  aria-label="Resolución"
                  value={videoQuality}
                  onChange={(e) => setVideoQuality(e.target.value as AiVideoQuality)}
                  className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2 py-1.5 text-xs font-semibold"
                >
                  {AI_VIDEO_QUALITY_LIST.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-[var(--rf-muted)]">
                Costo estimado:{" "}
                <strong className="text-[var(--rf-ink)]">
                  ~${videoEstimate.estimatedUsd.toFixed(2)} USD
                </strong>{" "}
                ({videoEstimate.clampedSeconds}s · aprox. {videoEstimate.clipsPerTenUsd} clips con tus $10/mes de Google AI Pro).
              </p>

              <button
                disabled={busy !== null}
                onClick={handleGenerateVideo}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
              >
                {busy === "gen-video" ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Film className="h-4 w-4" strokeWidth={1.75} />
                )}
                Generar Video Cine IA (~${videoEstimate.estimatedUsd.toFixed(2)} USD)
              </button>
            </>
          )}
        </section>

        {/* RIGHT UNIFIED GALLERY */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[var(--rf-ink)]">
              Galería creativa de {brand.name} ({visuals.length})
            </h2>
            <span className="text-[11px] font-medium text-[var(--rf-muted)]">
              Todo lo generado queda disponible en Reels, Carruseles y Video-Historias
            </span>
          </div>

          {visuals.length === 0 ? (
            <div className="flex min-h-[380px] flex-col items-center justify-center rounded-[16px] border border-[var(--rf-border)] bg-[var(--rf-stage)] p-10 text-center">
              <Sparkles className="h-9 w-9 text-[var(--rf-muted)]" strokeWidth={1.5} />
              <h3 className="mt-3 font-display text-base font-bold text-[var(--rf-ink)]">
                Tu galería 2D / 3D / Video IA está lista
              </h3>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--rf-muted)]">
                Elige un estilo a la izquierda (Render 3D Octane, Cine Animado, Sticker PNG Transparente o Editorial) para generar tu primera pieza con Nano Banana 3 y luego animarla a video con 1 clic.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {visuals.map((asset) => (
                <div
                  key={asset.id}
                  className="flex flex-col overflow-hidden rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)]"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-[var(--rf-stage)]">
                    {asset.kind === "video" ? (
                      <video
                        src={asset.url}
                        controls
                        loop
                        muted
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={asset.url}
                        alt={asset.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute top-2.5 left-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      {asset.kind === "video"
                        ? `Video · ${asset.quality ?? "720p"}`
                        : asset.transparentBackground
                          ? "PNG Alpha 2K"
                          : "Render 2K"}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                    <div>
                      <div className="truncate text-xs font-bold text-[var(--rf-ink)]">
                        {asset.title}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[var(--rf-muted)]">
                        {asset.model} · {asset.aspectRatio}
                        {asset.estimatedUsd ? ` · ~$${asset.estimatedUsd.toFixed(2)}` : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {asset.kind === "image" ? (
                        <button
                          type="button"
                          onClick={() => handleAnimateFromGallery(asset)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--rf-ink)] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                        >
                          <Play className="h-3 w-3" strokeWidth={1.75} /> Animar en Video
                        </button>
                      ) : null}
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="inline-flex items-center justify-center gap-1 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--rf-ink)]"
                      >
                        <Download className="h-3 w-3" strokeWidth={1.75} />
                      </a>
                      <button
                        disabled={busy !== null}
                        onClick={() => void handleDeleteAsset(asset.id)}
                        aria-label={`Eliminar ${asset.title}`}
                        className="rounded-full border border-[var(--rf-border)] p-1.5 text-[var(--rf-muted)] hover:border-rose-500 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
