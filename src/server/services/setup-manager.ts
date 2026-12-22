import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { ensureBrowser } from "@remotion/renderer";
import type { SetupStatus } from "../../shared/types.ts";
import { assertLocalVoiceStudioUrl } from "../security/url-guard.ts";

function scrubPotentialSecrets(message: string): string {
  return message
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
    .replace(/AQ\.[0-9A-Za-z._-]{16,}/g, "[REDACTED_KEY]")
    .replace(/(key|token|authorization)=[^\s&"']+/gi, "$1=[REDACTED]")
    .slice(0, 180);
}

export class SetupManager {
  private readonly projectRoot: string;
  private readonly envPath: string;

  constructor(projectRoot: string) {
    this.projectRoot = path.resolve(projectRoot);
    this.envPath = path.join(this.projectRoot, ".env");
    this.loadEnvIntoProcess();
  }

  loadEnvIntoProcess(): void {
    if (!existsSync(this.envPath)) {
      return;
    }
    const content = readFileSync(this.envPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const idx = line.indexOf("=");
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key) {
        process.env[key] = val;
      }
    }
  }

  private readEnvMap(): Map<string, string> {
    const map = new Map<string, string>();
    if (!existsSync(this.envPath)) return map;
    for (const rawLine of readFileSync(this.envPath, "utf8").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const idx = line.indexOf("=");
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      if (key) map.set(key, val);
    }
    return map;
  }

  assertLocalVoiceStudioUrl(rawUrl: string): string {
    return assertLocalVoiceStudioUrl(rawUrl);
  }

  saveEnvUpdates(updates: Record<string, string | undefined>): void {
    const allowedKeys = new Set([
      "GEMINI_API_KEY",
      "GEMINI_TEXT_MODEL",
      "GEMINI_TTS_MODEL",
      "GEMINI_TTS_VOICE",
      "MONID_API_KEY",
      "VOICESTUDIO_URL",
      "OMNIVOICE_API_KEY",
    ]);

    const map = this.readEnvMap();
    for (const [key, value] of Object.entries(updates)) {
      if (!allowedKeys.has(key) || value === undefined) continue;
      let clean = value.replace(/[\r\n]/g, "").trim();
      if (clean && key === "VOICESTUDIO_URL") {
        clean = assertLocalVoiceStudioUrl(clean);
      }
      if (clean) {
        map.set(key, clean);
        process.env[key] = clean;
      }
    }

    const lines = Array.from(map.entries()).map(([k, v]) => `${k}=${v}`);
    const tmpPath = `${this.envPath}.${crypto.randomUUID()}.tmp`;
    writeFileSync(tmpPath, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
    try {
      chmodSync(tmpPath, 0o600);
    } catch {
      // Windows does not support POSIX chmod bits
    }
    renameSync(tmpPath, this.envPath);
  }

  private isRemotionBrowserInstalled(): boolean {
    const cftDir = path.join(this.projectRoot, "node_modules", ".remotion", "chrome-for-testing");
    if (!existsSync(cftDir)) return false;
    try {
      return readdirSync(cftDir).length > 0;
    } catch {
      return false;
    }
  }

  private async isVoiceStudioRunning(rawUrl: string): Promise<boolean> {
    try {
      const safeOrigin = assertLocalVoiceStudioUrl(rawUrl);
      const res = await fetch(`${safeOrigin}/v1/audio/voices`, {
        redirect: "error",
        signal: AbortSignal.timeout(1500),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async getStatus(): Promise<SetupStatus> {
    let voiceStudioUrl = "http://localhost:3900";
    if (process.env.VOICESTUDIO_URL?.trim()) {
      try {
        voiceStudioUrl = assertLocalVoiceStudioUrl(process.env.VOICESTUDIO_URL);
      } catch {
        voiceStudioUrl = "http://localhost:3900";
      }
    }

    const voiceStudioInstalled =
      process.platform === "darwin" &&
      (existsSync("/Applications/VoiceStudio.app") ||
        existsSync("/Applications/OmniVoice Studio.app"));
    const voiceStudioRunning = await this.isVoiceStudioRunning(voiceStudioUrl);
    const scultaInstalled =
      spawnSync("sculta", ["--version"], { stdio: "ignore", shell: false, timeout: 1500 })
        .status === 0;

    return {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      remotionBrowserReady: this.isRemotionBrowserInstalled(),
      scultaInstalled,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      geminiModel: process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-4-hydrogen",
      geminiTtsModel: process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.8-flash-tts",
      monidConfigured: Boolean(process.env.MONID_API_KEY?.trim()),
      voiceStudioInstalled,
      voiceStudioRunning,
      voiceStudioUrl,
    };
  }

  async testGeminiConnection(apiKey: string): Promise<{ ok: boolean; message: string }> {
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      return { ok: false, message: "Ingresa una API Key de Google AI Studio." };
    }

    try {
      const ai = new GoogleGenAI({ apiKey: cleanKey, httpOptions: { timeout: 12_000 } });
      const pager = await ai.models.list({ config: { pageSize: 3 } });
      const first = pager.page[0];
      if (!first) {
        return { ok: false, message: "La API key respondió pero no devolvió modelos disponibles." };
      }
      return { ok: true, message: "Conexión con Google AI Studio verificada correctamente." };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error
            ? scrubPotentialSecrets(error.message)
            : "No se pudo verificar la API Key.",
      };
    }
  }

  async bootstrapRemotionBrowser(): Promise<{ ok: boolean; output: string }> {
    const result = await ensureBrowser({
      chromeMode: "chrome-for-testing",
    });
    return {
      ok: true,
      output:
        "path" in result
          ? `Chrome for Testing ready at ${result.path}`
          : `Remotion browser status: ${result.type}`,
    };
  }

  getVoiceStudioInstallGuide(): { ok: boolean; message: string; downloadUrl: string } {
    if (process.platform === "darwin" && process.arch === "arm64") {
      return {
        ok: true,
        downloadUrl: "https://voicestudio.sh",
        message:
          "Por seguridad, ReelForge no ejecuta scripts remotos automáticamente. Descarga VoiceStudio desde https://voicestudio.sh, ábrelo en /Applications y activa el servidor local en http://localhost:3900.",
      };
    }
    return {
      ok: false,
      downloadUrl: "https://voicestudio.sh",
      message:
        "VoiceStudio local está optimizado para macOS Apple Silicon (M1–M4). En esta plataforma usa Gemini 3.8 TTS o descarga VoiceStudio manualmente en https://voicestudio.sh.",
    };
  }
}
