import { GoogleGenAI } from "@google/genai";

const DEFAULT_FALLBACK_MODELS = [
  "gemini-4-hydrogen",
  "gemini-4-helium",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
];

// Avoid hammering models that already returned 429 daily quota for 10 minutes
const rateLimitedUntil = new Map<string, number>();

export interface GeminiJsonCallResult {
  text: string | null;
  modelUsed?: string;
  errorKind?: "quota" | "overloaded" | "auth" | "other";
  errorSummary?: string;
}

function classifyGeminiError(message: string): {
  kind: "quota" | "overloaded" | "auth" | "other";
  summary: string;
} {
  const lower = message.toLowerCase();
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("quota")) {
    return {
      kind: "quota",
      summary: "Límite diario del plan gratuito de Gemini alcanzado (429).",
    };
  }
  if (lower.includes("503") || lower.includes("high demand") || lower.includes("unavailable")) {
    return {
      kind: "overloaded",
      summary: "Los modelos de Gemini tienen alta demanda temporal (503).",
    };
  }
  if (
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("api key") ||
    lower.includes("api_key_invalid") ||
    lower.includes("unauthorized")
  ) {
    return {
      kind: "auth",
      summary: "API Key de Gemini rechazada o sin permisos.",
    };
  }
  return {
    kind: "other",
    summary: "No se pudo obtener respuesta de Gemini en este momento.",
  };
}

export async function callGeminiStructuredJson(params: {
  apiKey?: string;
  preferredModel?: string;
  systemInstruction: string;
  input: string;
  schema: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<GeminiJsonCallResult> {
  const apiKey = params.apiKey?.trim();
  if (!apiKey) {
    return { text: null, errorKind: "auth", errorSummary: "GEMINI_API_KEY no configurada." };
  }

  const candidates = Array.from(
    new Set([params.preferredModel?.trim(), ...DEFAULT_FALLBACK_MODELS].filter(Boolean)),
  ) as string[];

  const ai = new GoogleGenAI({ apiKey });
  const now = Date.now();
  let lastError: { kind: "quota" | "overloaded" | "auth" | "other"; summary: string } | null = null;

  for (const model of candidates) {
    const cooldown = rateLimitedUntil.get(model);
    if (cooldown && cooldown > now) {
      lastError ??= {
        kind: "quota",
        summary: "Límite diario del plan gratuito de Gemini alcanzado (429).",
      };
      continue;
    }

    try {
      const res = await ai.interactions.create(
        {
          model,
          system_instruction: params.systemInstruction,
          input: params.input,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: params.schema,
          },
          store: false,
        },
        {
          maxRetries: 0,
          timeout: params.timeoutMs ?? 14_000,
        },
      );

      const text = res.output_text?.trim();
      if (text) {
        return { text, modelUsed: model };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const classified = classifyGeminiError(msg);
      lastError = classified;

      if (classified.kind === "quota") {
        rateLimitedUntil.set(model, Date.now() + 10 * 60_000);
        continue;
      }
      if (classified.kind === "overloaded") {
        continue;
      }
      if (classified.kind === "auth") {
        break;
      }
    }
  }

  return {
    text: null,
    errorKind: lastError?.kind ?? "other",
    errorSummary: lastError?.summary ?? "No se pudo conectar con Gemini en este momento.",
  };
}
