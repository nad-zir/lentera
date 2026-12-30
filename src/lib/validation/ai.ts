import type { ValidationResult } from "./auth";

export type AiFeatureType =
  | "material_draft"
  | "illustration"
  | "questions"
  | "grading_assist";

export type AiDraftStatus = "draft" | "approved" | "rejected";

export type AiProviderType = "google-gemini" | "free-ai" | "openai-compatible";

export const AI_PROVIDER_PRESETS: Record<
  AiProviderType,
  {
    label: string;
    defaultBaseUrl: string;
    requiresApiKey: boolean;
    models: { id: string; label: string }[];
  }
> = {
  "google-gemini": {
    label: "Google AI Studio (Gemini)",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    requiresApiKey: true,
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Cepat & Hemat)" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Penalaran Kompleks)" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash (Stabil)" },
    ],
  },
  "free-ai": {
    label: "FreeAI (Tanpa API Key)",
    defaultBaseUrl: "https://text.pollinations.ai",
    requiresApiKey: false,
    models: [
      { id: "openai", label: "FreeAI General (OpenAI-Compatible)" },
      { id: "mistral", label: "FreeAI Mistral" },
      { id: "llama", label: "FreeAI Llama" },
    ],
  },
  "openai-compatible": {
    label: "OpenAI / Groq / OpenRouter / Custom",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresApiKey: true,
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini" },
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Groq)" },
      { id: "deepseek-chat", label: "DeepSeek Chat" },
    ],
  },
};

export const GEMINI_MODELS = AI_PROVIDER_PRESETS["google-gemini"].models;

export type GeminiModelId = string;

export function isAllowedGeminiModel(model: string): boolean {
  return model.trim().length >= 2 && model.trim().length <= 100;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return "Tanpa API Key (Gratis)";
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}

export const DEFAULT_GEMINI_BASE_URL =
  AI_PROVIDER_PRESETS["google-gemini"].defaultBaseUrl;

export interface GeminiKeyInput {
  label: string;
  provider?: AiProviderType;
  apiKey: string;
  baseUrl?: string;
  modelName: string;
  priority: number;
}

export function validateAiBaseUrl(rawUrl?: string): ValidationResult<string> {
  const trimmed = (rawUrl || DEFAULT_GEMINI_BASE_URL).trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (!isHttps && !isLocalHttp) {
      return {
        ok: false,
        error: "Base URL AI harus menggunakan HTTPS (atau localhost untuk server lokal).",
      };
    }
    return { ok: true, data: trimmed };
  } catch {
    return { ok: false, error: "Format Base URL AI tidak valid." };
  }
}

export function validateGeminiKeyInput(
  input: Partial<GeminiKeyInput>
): ValidationResult<GeminiKeyInput & { provider: AiProviderType; baseUrl: string }> {
  const label = (input.label || "").trim();
  if (label.length < 2 || label.length > 60) {
    return { ok: false, error: "Label Penyedia AI wajib diisi (2–60 karakter)." };
  }

  const provider: AiProviderType =
    input.provider === "free-ai" || input.provider === "openai-compatible"
      ? input.provider
      : "google-gemini";

  const preset = AI_PROVIDER_PRESETS[provider];
  const apiKey = (input.apiKey || "").trim();
  if (preset.requiresApiKey && (apiKey.length < 12 || /\s/.test(apiKey))) {
    return {
      ok: false,
      error: "Format API Key tidak valid (minimal 12 karakter tanpa spasi).",
    };
  }

  const baseUrlCheck = validateAiBaseUrl(input.baseUrl || preset.defaultBaseUrl);
  if (!baseUrlCheck.ok) return baseUrlCheck;

  const modelName = (input.modelName || preset.models[0].id).trim();
  if (!isAllowedGeminiModel(modelName)) {
    return { ok: false, error: "Nama model AI tidak valid." };
  }

  const priority = Number(input.priority ?? 1);
  if (!Number.isInteger(priority) || priority < 1 || priority > 99) {
    return { ok: false, error: "Prioritas harus berupa angka 1–99." };
  }

  return {
    ok: true,
    data: {
      label,
      provider,
      apiKey,
      baseUrl: baseUrlCheck.data,
      modelName,
      priority,
    },
  };
}

export function sanitizeTextForAi(text: string): string {
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[email-disamarkan]")
    .replace(/\b(\+62|62|0)8[1-9][0-9]{6,10}\b/g, "[telepon-disamarkan]")
    .replace(/\b\d{16}\b/g, "[nik-disamarkan]");
}

export interface AiGenerateRequestInput {
  featureType: AiFeatureType;
  subject: string;
  classGroup?: string;
  topic: string;
  objectives?: string;
  includeIllustration?: boolean;
  questionType?: "multiple_choice" | "short_answer" | "essay" | "custom";
  questionCount?: number;
  rubric?: string;
  studentAnswer?: string;
  maxScore?: number;
}

export function validateAiGenerateRequest(
  input: Partial<AiGenerateRequestInput>
): ValidationResult<AiGenerateRequestInput> {
  const validTypes: AiFeatureType[] = [
    "material_draft",
    "illustration",
    "questions",
    "grading_assist",
  ];
  if (!input.featureType || !validTypes.includes(input.featureType)) {
    return { ok: false, error: "Jenis fitur AI tidak valid." };
  }

  const subject = (input.subject || "").trim();
  const topic = (input.topic || "").trim();
  if (subject.length < 2 || topic.length < 3) {
    return {
      ok: false,
      error: "Mata pelajaran dan topik/judul wajib diisi.",
    };
  }

  if (input.featureType === "grading_assist") {
    const answer = (input.studentAnswer || "").trim();
    if (answer.length < 3) {
      return {
        ok: false,
        error: "Jawaban uraian yang akan dikoreksi wajib diisi (tanpa data pribadi siswa).",
      };
    }
  }

  return {
    ok: true,
    data: {
      featureType: input.featureType,
      subject,
      classGroup: input.classGroup ? input.classGroup.trim() : "",
      topic: sanitizeTextForAi(topic),
      objectives: input.objectives ? sanitizeTextForAi(input.objectives.trim()) : "",
      includeIllustration: input.includeIllustration !== false,
      questionType: input.questionType || "multiple_choice",
      questionCount: Math.max(1, Math.min(10, Number(input.questionCount ?? 3))),
      rubric: input.rubric ? sanitizeTextForAi(input.rubric.trim()) : "",
      studentAnswer: input.studentAnswer
        ? sanitizeTextForAi(input.studentAnswer.trim())
        : "",
      maxScore: Math.max(1, Math.min(100, Number(input.maxScore ?? 25))),
    },
  };
}
