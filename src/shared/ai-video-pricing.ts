import type { AiVideoQuality } from "./types.ts";

export const AI_VIDEO_MODEL_ID = "gemini-omni-1.2-flash";

export interface AiVideoQualityMeta {
  id: AiVideoQuality;
  label: string;
  shortLabel: string;
  usdPerSecond: number;
  note: string;
}

export const AI_VIDEO_QUALITY_META: Record<AiVideoQuality, AiVideoQualityMeta> = {
  "360p": {
    id: "360p",
    label: "360p · Borrador ultra económico (~$0.023/s)",
    shortLabel: "360p Borrador",
    usdPerSecond: 0.0232,
    note: "Ideal para probar encuadres gastando centavos.",
  },
  "720p": {
    id: "720p",
    label: "720p · HD Recomendado (~$0.070/s)",
    shortLabel: "720p HD",
    usdPerSecond: 0.0695,
    note: "Mejor balance calidad/precio para Reels y TikTok.",
  },
  "1080p": {
    id: "1080p",
    label: "1080p · Full HD (~$0.104/s)",
    shortLabel: "1080p Full HD",
    usdPerSecond: 0.1043,
    note: "Alta nitidez para planos macro y productos.",
  },
  "4k": {
    id: "4k",
    label: "4K · Cine (~$0.209/s)",
    shortLabel: "4K Cine",
    usdPerSecond: 0.2085,
    note: "Máxima resolución (tarda más en generar).",
  },
};

export const AI_VIDEO_QUALITY_LIST: AiVideoQualityMeta[] = [
  AI_VIDEO_QUALITY_META["360p"],
  AI_VIDEO_QUALITY_META["720p"],
  AI_VIDEO_QUALITY_META["1080p"],
  AI_VIDEO_QUALITY_META["4k"],
];

export function clampAiVideoDuration(
  durationSeconds: number,
  hasTwoKeyframes = false,
): number {
  const maxAllowed = hasTwoKeyframes ? 10 : 15;
  const rounded = Math.round(Number(durationSeconds) || 4);
  return Math.max(3, Math.min(maxAllowed, rounded));
}

export function estimateAiVideoClipCost(params: {
  quality: AiVideoQuality;
  durationSeconds: number;
  hasTwoKeyframes?: boolean;
}): {
  model: string;
  clampedSeconds: number;
  usdPerSecond: number;
  estimatedUsd: number;
  clipsPerTenUsd: number;
} {
  const meta = AI_VIDEO_QUALITY_META[params.quality] ?? AI_VIDEO_QUALITY_META["720p"];
  const clampedSeconds = clampAiVideoDuration(
    params.durationSeconds,
    Boolean(params.hasTwoKeyframes),
  );
  const estimatedUsd = Number((clampedSeconds * meta.usdPerSecond).toFixed(3));
  const clipsPerTenUsd = Math.max(1, Math.floor(10 / Math.max(0.01, estimatedUsd)));
  return {
    model: AI_VIDEO_MODEL_ID,
    clampedSeconds,
    usdPerSecond: meta.usdPerSecond,
    estimatedUsd,
    clipsPerTenUsd,
  };
}
