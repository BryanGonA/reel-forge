import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { VISUAL_STYLE_PRESETS } from "../../shared/visual-styles.ts";
import type {
  BrandProfile,
  VisualAssetAspect,
  VisualStylePreset,
} from "../../shared/types.ts";

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const IMAGE_MODELS = ["gemini-nano-banana-3", "gemini-nano-banana-2.1"] as const;

function sanitizeImageError(raw: string, apiKey?: string): string {
  let msg = raw || "No se pudo generar la imagen IA.";
  if (apiKey && apiKey.length >= 8) {
    msg = msg.split(apiKey).join("[REDACTED_KEY]");
  }
  msg = msg
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]")
    .replace(/AQ\.[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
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
      "Nano Banana 3 requiere créditos o Paid Tier activo en Google AI Studio. " +
      "Si tienes Google AI Pro, reclama tus $10/mes en aistudio.google.com → «Claim monthly credits»."
    );
  }
  return msg.length > 320 ? `${msg.slice(0, 317)}...` : msg;
}

export async function generateVisualImageWithAI(params: {
  brand: BrandProfile;
  prompt: string;
  stylePreset: VisualStylePreset;
  aspectRatio: VisualAssetAspect;
  transparentBackground?: boolean;
  referenceImageLocalPaths?: string[];
  outputPngPath: string;
  apiKey?: string;
}): Promise<{
  ok: boolean;
  message: string;
  model: string;
  estimatedUsd: number;
}> {
  const apiKey = params.apiKey?.trim();
  if (!apiKey) {
    return {
      ok: false,
      message:
        "Configura tu GEMINI_API_KEY en el Paso 1 (y reclama tus $10/mes de Google AI Pro en AI Studio) para generar visuales 2D/3D con Nano Banana 3.",
      model: IMAGE_MODELS[0],
      estimatedUsd: 0.04,
    };
  }

  const userPrompt = params.prompt.trim();
  if (!userPrompt) {
    return {
      ok: false,
      message: "Describe la escena, producto o personaje 2D/3D que quieres generar.",
      model: IMAGE_MODELS[0],
      estimatedUsd: 0.04,
    };
  }

  const style = VISUAL_STYLE_PRESETS[params.stylePreset] ?? VISUAL_STYLE_PRESETS["product-3d-octane"];
  const wantTransparent = Boolean(params.transparentBackground ?? style.defaultTransparent);

  const composedPrompt = [
    userPrompt,
    `Brand aesthetic context: ${params.brand.name} (${params.brand.niche}), signature accent color ${params.brand.accentColor}.`,
    `Art direction: ${style.promptDirective}`,
    params.referenceImageLocalPaths?.length
      ? "Maintain strong visual consistency with the provided reference image(s) for product design, shape, colors, or character identity."
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const inputParts: Array<Record<string, unknown>> = [];
  for (const localPath of (params.referenceImageLocalPaths ?? []).slice(0, 3)) {
    if (!existsSync(localPath)) continue;
    const ext = path.extname(localPath).toLowerCase();
    const mimeType = IMAGE_MIME_BY_EXT[ext] ?? "image/png";
    const data = readFileSync(localPath).toString("base64");
    inputParts.push({ type: "image", mime_type: mimeType, data });
  }
  inputParts.push({ type: "text", text: composedPrompt });

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: "v1beta", timeout: 180_000 },
  });

  let lastError = "No se pudo generar la imagen.";
  for (const model of IMAGE_MODELS) {
    try {
      const responseFormat: Record<string, unknown> = {
        type: "image",
        aspect_ratio: params.aspectRatio,
        image_size: "2K",
        mime_type: "image/png",
      };
      if (wantTransparent && model === "gemini-nano-banana-3") {
        responseFormat.background = "transparent";
      }

      const interaction = await ai.interactions.create({
        model,
        input: inputParts as never,
        response_modalities: ["image"],
        ...(model === "gemini-nano-banana-3"
          ? { generation_config: { thinking_level: "medium" } as never }
          : {}),
        response_format: responseFormat as never,
        store: false,
      });

      const b64 = interaction.output_image?.data;
      if (b64) {
        mkdirSync(path.dirname(params.outputPngPath), { recursive: true });
        writeFileSync(params.outputPngPath, Buffer.from(b64, "base64"));
        return {
          ok: true,
          message: `Visual 2D/3D generado en 2K con ${model} (${style.label}).`,
          model,
          estimatedUsd: model === "gemini-nano-banana-3" ? 0.04 : 0.02,
        };
      }
      lastError = `${model} no devolvió datos de imagen.`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      const lower = lastError.toLowerCase();
      if (lower.includes("401") || lower.includes("api_key_invalid")) {
        break;
      }
    }
  }

  return {
    ok: false,
    message: sanitizeImageError(lastError, apiKey),
    model: IMAGE_MODELS[0],
    estimatedUsd: 0.04,
  };
}
