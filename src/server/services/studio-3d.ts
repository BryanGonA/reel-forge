import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { deriveBrandArtDirection } from "../../shared/art-direction.ts";
import type { BrandProfile, Scene3DPreset, Scene3DProject } from "../../shared/types.ts";
import { callGeminiStructuredJson } from "./gemini-client.ts";

const execFileAsync = promisify(execFile);

const MAX_SCULTA_SCRIPT_BYTES = 16 * 1024;

export function isScultaCliAvailable(): boolean {
  try {
    return (
      spawnSync("sculta", ["--version"], { stdio: "ignore", shell: false, timeout: 1500 })
        .status === 0
    );
  } catch {
    return false;
  }
}

export function sanitizeScultaPipeCode(raw: string): string {
  const clean = raw.replace(/\0/g, "").trim();
  if (!clean) {
    throw new Error("El script Sculta-Pipe está vacío.");
  }
  if (Buffer.byteLength(clean, "utf8") > MAX_SCULTA_SCRIPT_BYTES) {
    throw new Error("El script Sculta-Pipe supera el tamaño máximo permitido (16 KB).");
  }
  return clean;
}

const ScultaGenSchema = z.object({
  title: z.string(),
  scultaPipeCode: z.string(),
  recommendedPreset: z.enum([
    "bottle-label",
    "gift-box",
    "floating-card",
    "pedestal-showcase",
    "custom-glb",
  ]),
  headline: z.string(),
  sublabel: z.string(),
});

export async function generateScultaRecipe(params: {
  brand: BrandProfile;
  prompt: string;
  preferredPreset?: Scene3DPreset;
  apiKey?: string;
  textModel?: string;
}): Promise<{
  title: string;
  scultaPipeCode: string;
  recommendedPreset: Scene3DPreset;
  headline: string;
  sublabel: string;
}> {
  const cleanPrompt = params.prompt.trim() || `Empaque 3D de ${params.brand.name}`;
  const lower = cleanPrompt.toLowerCase();

  let fallbackPreset: Scene3DPreset = params.preferredPreset ?? "bottle-label";
  const PIPE_BY_PRESET: Record<Scene3DPreset, string> = {
    "bottle-label": [
      "# Sculta-Pipe: Botella / Envase con bisel superior",
      "cylinder(r=32, h=140, segments=48)",
      "  |> fillet(select=top_rim, r=6)",
      "  |> union(cylinder(r=14, h=28, segments=32) |> translate(z=140))",
    ].join("\n"),
    "gift-box": [
      "# Sculta-Pipe: Caja de empaque premium con bordes suavizados",
      "box(w=90, d=90, h=95)",
      "  |> fillet(select=vertical_edges, r=8)",
      "  |> fillet(select=top_rim, r=3)",
    ].join("\n"),
    "floating-card": [
      "# Sculta-Pipe: Tarjeta / Sticker 3D con relieve",
      "box(w=86, d=8, h=118)",
      "  |> fillet(select=all_edges, r=3)",
    ].join("\n"),
    "pedestal-showcase": [
      "# Sculta-Pipe: Pedestal escalonado de exhibición",
      "cylinder(r=55, h=18, segments=48)",
      "  |> union(cylinder(r=38, h=32, segments=48) |> translate(z=18))",
      "  |> fillet(select=top_rim, r=4)",
    ].join("\n"),
    "custom-glb": "# Modelo .glb externo cargado en el escenario Three.js",
  };

  if (!params.preferredPreset) {
    if (/(botella|envase|frasco|termo|cilindro)/.test(lower)) {
      fallbackPreset = "bottle-label";
    } else if (/(caja|box|empaque|regalo|paquete)/.test(lower)) {
      fallbackPreset = "gift-box";
    } else if (/(pedestal|stand|exhibidor|display|trofeo)/.test(lower)) {
      fallbackPreset = "pedestal-showcase";
    } else if (/(tarjeta|sticker|etiqueta|card|badge|placa)/.test(lower)) {
      fallbackPreset = "floating-card";
    }
  }
  const fallbackPipe = PIPE_BY_PRESET[fallbackPreset];

  if (params.apiKey?.trim()) {
    const aiRes = await callGeminiStructuredJson({
      apiKey: params.apiKey,
      preferredModel: params.textModel,
      systemInstruction: [
        "You are a 3D Packaging & Motion Designer using Sculta (wrong-nebula/sculta, Sculta-Pipe DSL) and Remotion Three.js.",
        "Return a concise title, a clean Sculta-Pipe modeling recipe (`scultaPipeCode`), the best fallback procedural preset (`bottle-label`, `gift-box`, `floating-card`, or `pedestal-showcase`), a punchy 4-6 word Spanish `headline`, and a short `sublabel`.",
        "Return ONLY valid JSON.",
      ].join("\n"),
      input: `Brand: ${params.brand.name} (${params.brand.niche})\n3D Request: ${cleanPrompt}`,
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          scultaPipeCode: { type: "string" },
          recommendedPreset: {
            type: "string",
            enum: ["bottle-label", "gift-box", "floating-card", "pedestal-showcase", "custom-glb"],
          },
          headline: { type: "string" },
          sublabel: { type: "string" },
        },
        required: ["title", "scultaPipeCode", "recommendedPreset", "headline", "sublabel"],
      },
      timeoutMs: 12_000,
    });
    if (aiRes.text) {
      try {
        return ScultaGenSchema.parse(JSON.parse(aiRes.text));
      } catch {
        // Fall back cleanly
      }
    }
  }

  return {
    title: `3D: ${cleanPrompt.slice(0, 56)}`,
    scultaPipeCode: fallbackPipe,
    recommendedPreset: fallbackPreset,
    headline: cleanPrompt.length <= 42 ? cleanPrompt : `Tu diseño 3D en ${params.brand.name}`,
    sublabel: params.brand.freeShippingNote || params.brand.tagline || "Escena 3D lista para Reels",
  };
}

export async function compileScultaPipeToGlb(params: {
  scultaPipeCode: string;
  tempDir: string;
  outputGlbPath: string;
}): Promise<{ ok: boolean; message: string }> {
  let safeCode: string;
  try {
    safeCode = sanitizeScultaPipeCode(params.scultaPipeCode);
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Script Sculta-Pipe inválido.",
    };
  }
  if (!isScultaCliAvailable()) {
    return {
      ok: false,
      message:
        "El CLI opcional `sculta` (wrong-nebula/sculta, ~0.8 MB) no está instalado en este equipo. Instálalo en tu terminal con `npm i -g sculta-3d` para compilar .glb directamente, o usa los mockups 3D integrados / sube cualquier archivo .glb.",
    };
  }

  mkdirSync(params.tempDir, { recursive: true });
  mkdirSync(path.dirname(params.outputGlbPath), { recursive: true });
  const tmpInput = path.join(params.tempDir, `sculta-${crypto.randomUUID().slice(0, 8)}.sculta`);
  writeFileSync(tmpInput, safeCode, "utf8");

  try {
    // Minimal env (no API keys leaked to subprocess) + shell: false
    const minimalEnv: NodeJS.ProcessEnv = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
    };
    await execFileAsync(
      "sculta",
      ["export", tmpInput, "--output", params.outputGlbPath],
      { shell: false, timeout: 25_000, env: minimalEnv },
    );
    if (!existsSync(params.outputGlbPath)) {
      return {
        ok: false,
        message: "Sculta terminó sin generar el archivo .glb. Revisa la sintaxis de tu script.",
      };
    }
    return { ok: true, message: "Modelo .glb compilado con Sculta correctamente." };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Sculta reportó un error al compilar: ${err.message.slice(0, 180)}`
          : "Error al compilar con Sculta.",
    };
  } finally {
    try {
      if (existsSync(tmpInput)) unlinkSync(tmpInput);
    } catch {
      // Ignore cleanup error
    }
  }
}

export function buildScene3DProject(params: {
  brand: BrandProfile;
  title: string;
  preset: Scene3DPreset;
  headline: string;
  sublabel: string;
  textureImageSrc?: string;
  glbSrc?: string;
  scultaPrompt?: string;
  scultaPipeCode?: string;
  cameraMotion?: "orbit-360" | "hero-sweep" | "float-tilt";
  lightingMood?: "studio-soft" | "dramatic-rim" | "warm-sunset";
}): Scene3DProject {
  const now = new Date().toISOString();
  const id = `scene3d-${crypto.randomUUID().slice(0, 8)}`;
  const art = deriveBrandArtDirection(params.brand, false);
  const firstImg =
    params.textureImageSrc ||
    params.brand.sources.find((s) => s.kind === "local_photo" && s.localPath)?.localPath?.replace(/^/, "/workspace-files/") ||
    params.brand.sources.find((s) => s.images.length > 0)?.images[0];

  return {
    id,
    brandId: params.brand.id,
    title: params.title,
    scultaPrompt: params.scultaPrompt || "",
    scultaPipeCode: params.scultaPipeCode || "",
    renderProps: {
      id,
      brandName: params.brand.name,
      handle: params.brand.instagramHandle || params.brand.name,
      fps: 30,
      durationSeconds: 8,
      preset: params.preset,
      glbSrc: params.glbSrc,
      textureImageSrc: firstImg,
      headline: params.headline,
      sublabel: params.sublabel,
      priceLabel: params.brand.sources.find((s) => s.priceLabel)?.priceLabel,
      cameraMotion: params.cameraMotion ?? "orbit-360",
      lightingMood: params.lightingMood ?? "studio-soft",
      artDirection: art,
    },
    createdAt: now,
    updatedAt: now,
  };
}
