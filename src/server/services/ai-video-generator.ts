import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import {
  AI_VIDEO_MODEL_ID,
  clampAiVideoDuration,
  estimateAiVideoClipCost,
} from "../../shared/ai-video-pricing.ts";
import type { AiVideoQuality, StoryFilmAspect } from "../../shared/types.ts";

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

function sanitizeProviderError(raw: string, apiKey?: string): string {
  let msg = raw || "Error desconocido al generar video con Gemini.";
  if (apiKey && apiKey.length >= 8) {
    msg = msg.split(apiKey).join("[REDACTED_KEY]");
  }
  msg = msg
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]")
    .replace(/AQ\.[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
    .replace(/([?&](?:key|api_key|apiKey|access_token|auth|signature)=)[^&\s"'<>]+/gi, "$1[REDACTED]")
    .replace(/\s+/g, " ")
    .trim();

  const lower = msg.toLowerCase();
  if (
    lower.includes("billing") ||
    lower.includes("402") ||
    lower.includes("403") ||
    lower.includes("paid") ||
    lower.includes("quota") ||
    lower.includes("429")
  ) {
    return (
      "La generación de Video IA (gemini-omni-1.2-flash) requiere tener créditos o Paid Tier activo en Google AI Studio. " +
      "Si tienes Google AI Pro, reclama tus $10/mes en aistudio.google.com → «Claim monthly credits» o sube un .mp4 generado en Google Flow."
    );
  }
  return msg.length > 360 ? `${msg.slice(0, 357)}...` : msg;
}

async function uploadLocalImageAndWaitActive(
  ai: GoogleGenAI,
  localFilePath: string,
): Promise<{ uri: string; mimeType: string }> {
  if (!existsSync(localFilePath)) {
    throw new Error("La imagen de fotograma de referencia no existe en el workspace.");
  }
  const ext = path.extname(localFilePath).toLowerCase();
  const mimeType = IMAGE_MIME_BY_EXT[ext] ?? "image/png";

  const uploaded = await ai.files.upload({
    file: localFilePath,
    config: { mimeType },
  });

  if (!uploaded.name || !uploaded.uri) {
    throw new Error("No se pudo subir la imagen de referencia a Gemini Files API.");
  }

  let current = uploaded;
  const deadline = Date.now() + 45_000;
  while (current.state === "PROCESSING" && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    current = await ai.files.get({ name: current.name! });
  }

  if (current.state === "FAILED" || !current.uri) {
    throw new Error("Gemini Files API no pudo procesar la imagen de referencia.");
  }

  return { uri: current.uri, mimeType: current.mimeType || mimeType };
}

function appendRoleHint(prompt: string, hint: string): string {
  const clean = prompt.trim();
  if (!clean) return hint;
  const sep = /[.!?]$/.test(clean) ? "" : ".";
  return `${clean}${sep} ${hint}`;
}

export async function generateAiVideoClip(params: {
  prompt: string;
  aspectRatio: StoryFilmAspect;
  durationSeconds: number;
  quality: AiVideoQuality;
  outputMp4Path: string;
  firstFrameLocalPath?: string;
  lastFrameLocalPath?: string;
  apiKey?: string;
}): Promise<{
  ok: boolean;
  message: string;
  model: string;
  durationSeconds: number;
  estimatedUsd: number;
}> {
  const hasTwoKeyframes = Boolean(params.firstFrameLocalPath && params.lastFrameLocalPath);
  const estimate = estimateAiVideoClipCost({
    quality: params.quality,
    durationSeconds: params.durationSeconds,
    hasTwoKeyframes,
  });

  const apiKey = params.apiKey?.trim();
  if (!apiKey) {
    return {
      ok: false,
      message:
        "Configura tu GEMINI_API_KEY en el Paso 1 (y reclama tus $10/mes de Google AI Pro en AI Studio) para generar clips de Video IA, o sube cualquier .mp4 desde Google Flow.",
      model: estimate.model,
      durationSeconds: estimate.clampedSeconds,
      estimatedUsd: estimate.estimatedUsd,
    };
  }

  const rawPrompt = params.prompt.trim();
  if (!rawPrompt) {
    return {
      ok: false,
      message: "Escribe un prompt visual para describir la toma de Video IA.",
      model: estimate.model,
      durationSeconds: estimate.clampedSeconds,
      estimatedUsd: estimate.estimatedUsd,
    };
  }

  if (params.lastFrameLocalPath && !params.firstFrameLocalPath) {
    return {
      ok: false,
      message: "El fotograma final requiere seleccionar también un fotograma inicial.",
      model: estimate.model,
      durationSeconds: estimate.clampedSeconds,
      estimatedUsd: estimate.estimatedUsd,
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: 360_000 },
  });

  try {
    const inputParts: Array<Record<string, unknown>> = [];
    let promptText = rawPrompt;

    // Natural-language binding (per official Gemini Omni 1.2 Flash specification)
    if (params.firstFrameLocalPath) {
      const f1 = await uploadLocalImageAndWaitActive(ai, params.firstFrameLocalPath);
      inputParts.push({ type: "image", uri: f1.uri, mime_type: f1.mimeType });

      if (params.lastFrameLocalPath) {
        if (params.lastFrameLocalPath === params.firstFrameLocalPath) {
          inputParts.push({ type: "image", uri: f1.uri, mime_type: f1.mimeType });
          if (!/starting frame|first frame/i.test(promptText)) {
            promptText = appendRoleHint(
              promptText,
              "Use this image as both the starting frame and the final frame for a seamless loop.",
            );
          }
        } else {
          const f2 = await uploadLocalImageAndWaitActive(ai, params.lastFrameLocalPath);
          inputParts.push({ type: "image", uri: f2.uri, mime_type: f2.mimeType });
          if (!/starting frame|first frame/i.test(promptText)) {
            promptText = appendRoleHint(
              promptText,
              "Use the first image as the starting frame and the second image as the final frame.",
            );
          }
        }
      } else if (!/starting frame|first frame/i.test(promptText)) {
        promptText = appendRoleHint(promptText, "Use this image as the starting frame.");
      }
    }

    inputParts.push({ type: "text", text: promptText });

    const clampedDuration = clampAiVideoDuration(params.durationSeconds, hasTwoKeyframes);

    const interaction = await ai.interactions.create({
      model: AI_VIDEO_MODEL_ID,
      input: inputParts as never,
      response_format: {
        type: "video",
        delivery: "uri",
        aspect_ratio: params.aspectRatio,
        duration: `${clampedDuration}s`,
        resolution: params.quality,
      } as never,
      store: false,
    });

    let videoUri = interaction.output_video?.uri;
    if (!videoUri) {
      for (const step of interaction.steps ?? []) {
        if (step.type !== "model_output") continue;
        for (const item of step.content ?? []) {
          if (item.type === "video" && "uri" in item && typeof item.uri === "string") {
            videoUri = item.uri;
            break;
          }
        }
        if (videoUri) break;
      }
    }

    if (!videoUri) {
      return {
        ok: false,
        message: "Gemini Omni 1.2 Flash finalizó sin devolver archivo de video. Intenta simplificar el prompt.",
        model: AI_VIDEO_MODEL_ID,
        durationSeconds: clampedDuration,
        estimatedUsd: estimate.estimatedUsd,
      };
    }

    mkdirSync(path.dirname(params.outputMp4Path), { recursive: true });
    await ai.files.download({
      file: videoUri,
      downloadPath: params.outputMp4Path,
    });

    if (!existsSync(params.outputMp4Path)) {
      return {
        ok: false,
        message: "No se pudo guardar el archivo .mp4 descargado en el workspace.",
        model: AI_VIDEO_MODEL_ID,
        durationSeconds: clampedDuration,
        estimatedUsd: estimate.estimatedUsd,
      };
    }

    return {
      ok: true,
      message: `Clip IA generado con ${AI_VIDEO_MODEL_ID} (${params.quality} · ${clampedDuration}s · ~$${estimate.estimatedUsd.toFixed(2)} USD).`,
      model: AI_VIDEO_MODEL_ID,
      durationSeconds: clampedDuration,
      estimatedUsd: estimate.estimatedUsd,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: sanitizeProviderError(rawMsg, apiKey),
      model: estimate.model,
      durationSeconds: estimate.clampedSeconds,
      estimatedUsd: estimate.estimatedUsd,
    };
  }
}
