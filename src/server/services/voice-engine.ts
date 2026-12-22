import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import type { CaptionToken } from "../../shared/types.ts";
import { assertLocalVoiceStudioUrl } from "../security/url-guard.ts";

export function parseWavDurationSeconds(buffer: Buffer): number | null {
  if (buffer.length < 44) return null;
  if (
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WAVE"
  ) {
    return null;
  }

  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === "fmt " && dataStart + 16 <= buffer.length) {
      byteRate = buffer.readUInt32LE(dataStart + 8);
    } else if (chunkId === "data") {
      dataSize = chunkSize;
      break;
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (byteRate <= 0 || dataSize <= 0) return null;
  return Number((dataSize / byteRate).toFixed(3));
}

export function wrapPcm16MonoToWav(pcmData: Buffer, sampleRate = 24_000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcmData.byteLength;

  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmData]);
}

export function buildEstimatedCaptionsFromScript(
  script: string,
  totalDurationSeconds: number,
  startOffsetMs = 120,
): CaptionToken[] {
  const words = script
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

  if (words.length === 0) return [];

  const usableMs = Math.max(
    1200,
    Math.round(totalDurationSeconds * 1000) - startOffsetMs - 200,
  );
  const weights = words.map((word) =>
    Math.max(2, word.replace(/[^\p{L}\p{N}]/gu, "").length),
  );
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  let cursorMs = startOffsetMs;
  return words.map((word, index) => {
    const sliceMs = Math.max(
      110,
      Math.round((usableMs * (weights[index] ?? 3)) / totalWeight),
    );
    const startMs = cursorMs;
    const endMs =
      index === words.length - 1 ? startOffsetMs + usableMs : cursorMs + sliceMs;
    cursorMs = endMs;
    return {
      text: index === 0 ? word : ` ${word}`,
      startMs,
      endMs: Math.max(startMs + 80, endMs),
      timestampMs: startMs,
      confidence: null,
    };
  });
}

function parseDurationMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1000 ? Math.round(value) : Math.round(value * 1000);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.endsWith("s")) {
      const sec = Number(trimmed.slice(0, -1));
      return Number.isFinite(sec) ? Math.round(sec * 1000) : null;
    }
    const num = Number(trimmed);
    return Number.isFinite(num) ? Math.round(num * 1000) : null;
  }
  return null;
}

export async function synthesizeVoiceAndCaptions(params: {
  provider: "gemini" | "voicestudio";
  script: string;
  voiceName: string;
  voiceStyle: string;
  language: string;
  brandVocabulary: string[];
  outputPath: string;
  geminiApiKey?: string;
  geminiTtsModel?: string;
  voiceStudioUrl?: string;
  voiceStudioApiKey?: string;
}): Promise<{ durationSeconds: number; captions: CaptionToken[] }> {
  mkdirSync(path.dirname(params.outputPath), { recursive: true });
  let wavBuffer: Buffer;

  if (params.provider === "voicestudio") {
    const baseUrl = assertLocalVoiceStudioUrl(params.voiceStudioUrl || "http://localhost:3900");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (params.voiceStudioApiKey?.trim()) {
      headers.Authorization = `Bearer ${params.voiceStudioApiKey.trim()}`;
    }
    const res = await fetch(`${baseUrl}/v1/audio/speech`, {
      method: "POST",
      redirect: "error",
      headers,
      body: JSON.stringify({
        model: "omnivoice",
        voice: params.voiceName,
        input: params.script.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
        response_format: "wav",
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      throw new Error(`VoiceStudio local respondió HTTP ${res.status}. Verifica que esté abierto.`);
    }
    wavBuffer = Buffer.from(await res.arrayBuffer());
    writeFileSync(params.outputPath, wavBuffer);
  } else {
    const apiKey = params.geminiApiKey?.trim();
    if (!apiKey) {
      throw new Error("Configura tu GEMINI_API_KEY en el Paso 1 para generar voz con Gemini 3.8 TTS.");
    }
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta", timeout: 120_000 },
    });
    const interaction = await ai.interactions.create({
      model: params.geminiTtsModel?.trim() || "gemini-3.8-flash-tts",
      input: [
        {
          type: "text",
          text: params.script.trim(),
          annotations: [
            {
              type: "speech_metadata",
              style:
                params.voiceStyle.trim() ||
                "Confident, charismatic young Latin American creator speaking rapidly and expressively for a viral Instagram Reel.",
            },
          ],
        },
      ],
      response_modalities: ["audio"],
      generation_config: {
        speech_config: [{ voice: params.voiceName || "Zephyr", language: params.language || "es-CO" }],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error("Gemini 3.8 TTS no devolvió audio.");
    }

    const raw = Buffer.from(audio.data, "base64");
    const isAlreadyWav =
      raw.length >= 12 &&
      raw.toString("ascii", 0, 4) === "RIFF" &&
      raw.toString("ascii", 8, 12) === "WAVE";
    const rateMatch = /rate=(\d+)/i.exec(audio.mime_type || "");
    const sampleRate = rateMatch?.[1] ? Number(rateMatch[1]) : 24_000;
    wavBuffer = isAlreadyWav ? raw : wrapPcm16MonoToWav(raw, sampleRate);
    writeFileSync(params.outputPath, wavBuffer);
  }

  const durationSeconds = parseWavDurationSeconds(wavBuffer) ?? 14;
  let captions: CaptionToken[] | null = null;

  // Attempt exact word timestamps with gemini-transcribe-1 when GEMINI_API_KEY is available
  if (params.geminiApiKey?.trim()) {
    try {
      const ai = new GoogleGenAI({
        apiKey: params.geminiApiKey.trim(),
        httpOptions: { apiVersion: "v1beta", timeout: 90_000 },
      });
      const uploaded = await ai.files.upload({
        file: params.outputPath,
        config: { mimeType: "audio/wav" },
      });
      if (uploaded.uri) {
        const tr = await ai.interactions.create({
          model: "gemini-transcribe-1",
          input: [{ type: "audio", uri: uploaded.uri, mime_type: "audio/wav" }],
          generation_config: {
            transcription_config: {
              mode: { type: "verbatim", timestamp_granularities: ["word"] },
              language_codes: [params.language || "es-CO"],
              custom_vocabulary: params.brandVocabulary.slice(0, 20),
            },
          },
          store: false,
        });

        const parsed: CaptionToken[] = [];
        for (const step of tr.steps ?? []) {
          if (step.type !== "model_output") continue;
          for (const item of step.content ?? []) {
            if (item.type !== "text" || typeof item.text !== "string") continue;
            const buf = Buffer.from(item.text, "utf8");
            const anns = (item as { annotations?: Array<Record<string, unknown>> }).annotations ?? [];
            for (const ann of anns) {
              const sIdx = typeof ann.start_index === "number" ? ann.start_index : null;
              const eIdx = typeof ann.end_index === "number" ? ann.end_index : null;
              const startMs = parseDurationMs(ann.start_time ?? ann.start_offset ?? ann.start_ms);
              const endMs = parseDurationMs(ann.end_time ?? ann.end_offset ?? ann.end_ms);
              let word = typeof ann.word === "string" ? ann.word.trim() : "";
              if (!word && sIdx !== null && eIdx !== null && eIdx > sIdx) {
                word = buf.subarray(sIdx, eIdx).toString("utf8").trim();
              }
              if (word && startMs !== null && endMs !== null) {
                parsed.push({
                  text: parsed.length === 0 ? word : ` ${word}`,
                  startMs: Math.max(0, startMs),
                  endMs: Math.max(startMs + 80, endMs),
                  timestampMs: Math.max(0, startMs),
                  confidence: 1,
                });
              }
            }
          }
        }
        if (parsed.length > 0) captions = parsed;
      }
    } catch {
      // Fallback gracefully to weighted script timing
    }
  } else if (params.provider === "voicestudio") {
    try {
      const baseUrl = assertLocalVoiceStudioUrl(params.voiceStudioUrl || "http://localhost:3900");
      const form = new FormData();
      form.append("file", new Blob([readFileSync(params.outputPath)], { type: "audio/wav" }), "voice.wav");
      form.append("response_format", "verbose_json");
      form.append("timestamp_granularities[]", "word");
      const trRes = await fetch(`${baseUrl}/v1/audio/transcriptions`, {
        method: "POST",
        redirect: "error",
        body: form,
        signal: AbortSignal.timeout(60_000),
      });
      if (trRes.ok) {
        const data = (await trRes.json()) as { words?: Array<{ word?: string; start?: number; end?: number }> };
        if (Array.isArray(data.words) && data.words.length > 0) {
          captions = data.words
            .filter((w): w is { word: string; start: number; end: number } => Boolean(w.word) && typeof w.start === "number" && typeof w.end === "number")
            .map((w, idx) => ({
              text: idx === 0 ? w.word.trim() : ` ${w.word.trim()}`,
              startMs: Math.max(0, Math.round(w.start * 1000)),
              endMs: Math.max(80, Math.round(w.end * 1000)),
              timestampMs: Math.max(0, Math.round(w.start * 1000)),
              confidence: 1,
            }));
        }
      }
    } catch {
      // Fallback
    }
  }

  return {
    durationSeconds,
    captions:
      captions && captions.length > 0
        ? captions
        : buildEstimatedCaptionsFromScript(params.script, durationSeconds),
  };
}
