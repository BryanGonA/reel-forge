import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import type { BrandProfile } from "../../shared/types.ts";

const IMAGE_MODELS = ["gemini-3.1-flash-image", "gemini-2.5-flash-image"];

export async function generateBrandAvatarImage(params: {
  brand: BrandProfile;
  name: string;
  role: string;
  visualPrompt: string;
  outputPath: string;
  apiKey?: string;
}): Promise<{ ok: boolean; modelUsed?: string; message: string }> {
  const apiKey = params.apiKey?.trim();
  if (!apiKey) {
    return {
      ok: false,
      message:
        "Configura GEMINI_API_KEY para generar avatares con Nano Banana 3, o sube una foto base desde tu equipo.",
    };
  }

  const prompt = [
    `Create a clean, consistent brand character / presenter portrait for "${params.brand.name}" (${params.brand.niche || "creative brand"}).`,
    `Character Name: ${params.name}. Role: ${params.role}.`,
    `Visual description: ${params.visualPrompt}.`,
    `Style: Crisp studio portrait with soft warm lighting, clean solid backdrop harmonizing with ${params.brand.accentColor}, centered upper-body framing, high visual clarity, zero text overlays or watermarks.`,
  ].join(" ");

  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 25_000 } });
  let lastMsg = "No se pudo generar la imagen del avatar ahora.";

  for (const model of IMAGE_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseModalities: ["IMAGE"],
        },
      });

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        const inline = part.inlineData;
        if (inline?.data) {
          mkdirSync(path.dirname(params.outputPath), { recursive: true });
          writeFileSync(params.outputPath, Buffer.from(inline.data, "base64"));
          return {
            ok: true,
            modelUsed: model,
            message: `Avatar generado con ${model} y guardado como referencia persistente.`,
          };
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("429") || msg.toLowerCase().includes("quota")) {
        lastMsg =
          "Tu API Key alcanzó el cupo del plan gratuito para generación de imágenes (429). Puedes subir una foto base del personaje desde tu equipo o activar Paid Tier.";
      } else {
        lastMsg = "Servicio de generación de imágenes temporalmente ocupado. Puedes subir una foto base desde tu equipo.";
      }
    }
  }

  return { ok: false, message: lastMsg };
}
