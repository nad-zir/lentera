"use client";

import {
  AI_PROVIDER_PRESETS,
  DEFAULT_GEMINI_BASE_URL,
  type AiDraftStatus,
  type AiFeatureType,
  type AiProviderType,
} from "@/lib/validation/ai";

export interface GeminiKeyRecord {
  id: string;
  label: string;
  provider: AiProviderType;
  keyPreview: string;
  baseUrl: string;
  modelName: string;
  priority: number;
  isActive: boolean;
  lastStatus: "ready" | "ok" | "quota_exceeded" | "invalid_key";
  createdAt: string;
}

export interface AiGenerationLogRecord {
  id: string;
  teacherName: string;
  provider: "google-gemini" | "free-ai";
  modelName: string;
  featureType: AiFeatureType;
  promptSummary: string;
  resultText: string;
  imageDataUrl?: string;
  structuredQuestions?: Array<{
    questionType: "multiple_choice" | "short_answer" | "essay" | "custom";
    prompt: string;
    options: string[];
    answerKey: string;
    rubric: string;
    maxScore: number;
  }>;
  status: AiDraftStatus;
  keyLabel: string;
  createdAt: string;
}

const FREE_AI_ENABLED_KEY = "hpw:e-learning:free-ai-enabled:v1";

export function loadFreeAiEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(FREE_AI_ENABLED_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function saveFreeAiEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FREE_AI_ENABLED_KEY, String(enabled));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export const INITIAL_GEMINI_KEYS: GeminiKeyRecord[] = [
  {
    id: "gkey-1",
    label: "Google AI Studio — Utama",
    provider: "google-gemini",
    keyPreview: "AIzaSy••••••Demo1",
    baseUrl: DEFAULT_GEMINI_BASE_URL,
    modelName: "gemini-2.5-flash",
    priority: 1,
    isActive: true,
    lastStatus: "ready",
    createdAt: "2026-12-30T08:00",
  },
  {
    id: "gkey-2",
    label: "FreeAI Pollinations — Cadangan",
    provider: "free-ai",
    keyPreview: "Tanpa API Key (Gratis)",
    baseUrl: AI_PROVIDER_PRESETS["free-ai"].defaultBaseUrl,
    modelName: "openai",
    priority: 2,
    isActive: true,
    lastStatus: "ready",
    createdAt: "2026-12-30T08:05",
  },
];

export const INITIAL_AI_LOGS: AiGenerationLogRecord[] = [
  {
    id: "ailog-1",
    teacherName: "Drs. H. Ahmad Fauzi",
    provider: "google-gemini",
    modelName: "gemini-2.5-flash",
    featureType: "material_draft",
    promptSummary: "Matematika — Konsep Persamaan Linear Satu Variabel",
    resultText:
      "Draft Materi: Persamaan Linear Satu Variabel (PLSV) adalah kalimat terbuka dengan satu variabel berpangkat satu...",
    status: "approved",
    keyLabel: "Google AI Studio — Utama",
    createdAt: "2026-12-29T14:20",
  },
];

const AI_KEYS_STORAGE_KEY = "hpw:e-learning:ai-keys:v1";
const AI_LOGS_STORAGE_KEY = "hpw:e-learning:ai-logs:v1";

export function loadGeminiKeys(): GeminiKeyRecord[] {
  if (typeof window === "undefined") return INITIAL_GEMINI_KEYS;
  try {
    const raw = window.localStorage.getItem(AI_KEYS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        AI_KEYS_STORAGE_KEY,
        JSON.stringify(INITIAL_GEMINI_KEYS)
      );
      return INITIAL_GEMINI_KEYS;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as GeminiKeyRecord[])
      : INITIAL_GEMINI_KEYS;
  } catch {
    return INITIAL_GEMINI_KEYS;
  }
}

export function saveGeminiKeys(records: GeminiKeyRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_KEYS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function loadAiLogs(): AiGenerationLogRecord[] {
  if (typeof window === "undefined") return INITIAL_AI_LOGS;
  try {
    const raw = window.localStorage.getItem(AI_LOGS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        AI_LOGS_STORAGE_KEY,
        JSON.stringify(INITIAL_AI_LOGS)
      );
      return INITIAL_AI_LOGS;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AiGenerationLogRecord[]) : INITIAL_AI_LOGS;
  } catch {
    return INITIAL_AI_LOGS;
  }
}

export function saveAiLogs(records: AiGenerationLogRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_LOGS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}
