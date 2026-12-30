"use client";

import type {
  AssessmentQuestionInput,
  AssessmentStatus,
  AssessmentType,
  AttemptStatus,
} from "@/lib/validation/assessments";

export interface AssessmentRecord {
  id: string;
  title: string;
  description: string;
  assessmentType: AssessmentType;
  classGroup: string;
  subject: string;
  chapterTitle?: string;
  shuffleQuestions: boolean;
  dueAt: string;
  status: AssessmentStatus;
  questions: AssessmentQuestionInput[];
}

export interface AssessmentAttemptRecord {
  id: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  startedAt: string;
  submittedAt?: string;
  status: AttemptStatus;
  autoScore: number;
  aiRecommendedScore?: number;
  aiFeedback?: string;
  finalScore?: number;
  feedback?: string;
  answers: Record<string, string>;
}

export const INITIAL_ASSESSMENTS: AssessmentRecord[] = [
  {
    id: "asm-1",
    title: "Uji Kompetensi Aljabar & Persamaan Linear",
    description:
      "Kerjakan soal pilihan ganda, isian singkat, dan uraian berikut dengan teliti. Soal objektif dinilai otomatis setelah dikumpulkan.",
    assessmentType: "chapter_summative",
    classGroup: "Paket C - IPS 1",
    subject: "Matematika",
    chapterTitle: "BAB 1: Persamaan & Pertidaksamaan Linear",
    shuffleQuestions: false,
    dueAt: "2027-01-10T23:59",
    status: "published",
    questions: [
      {
        id: "q-101",
        sequence: 1,
        questionType: "multiple_choice",
        prompt: "Nilai x yang memenuhi persamaan 3x - 5 = 10 adalah ...",
        options: ["3", "4", "5", "6"],
        answerKey: "5",
        rubric: "",
        maxScore: 25,
      },
      {
        id: "q-102",
        sequence: 2,
        questionType: "short_answer",
        prompt: "Jika 2x + 4 = 12, maka nilai x adalah ...",
        options: [],
        answerKey: "4|empat",
        rubric: "",
        maxScore: 25,
      },
      {
        id: "q-103",
        sequence: 3,
        questionType: "essay",
        prompt:
          "Tuliskan langkah-langkah menyelesaikan pertidaksamaan 2(x - 3) <= 8 dan sebutkan himpunan penyelesaiannya!",
        options: [],
        answerKey: "",
        rubric:
          "25 poin untuk penjabaran aljabar yang tepat, 25 poin untuk himpunan penyelesaian x <= 7.",
        maxScore: 50,
      },
    ],
  },
  {
    id: "asm-2",
    title: "Proyek Mini: Kerangka Teks Eksposisi",
    description:
      "Susun gagasan utama teks eksposisi bertema lingkungan sekitar PKBM beserta fakta pendukungnya.",
    assessmentType: "daily",
    classGroup: "Paket C - IPS 1",
    subject: "Bahasa Indonesia",
    chapterTitle: "BAB 1: Struktur Teks Eksposisi",
    shuffleQuestions: false,
    dueAt: "2027-01-12T23:59",
    status: "published",
    questions: [
      {
        id: "q-201",
        sequence: 1,
        questionType: "multiple_choice",
        prompt: "Bagian pembuka dalam teks eksposisi yang berisi sudut pandang penulis disebut ...",
        options: ["Tesis", "Argumentasi", "Penegasan Ulang", "Orientasi"],
        answerKey: "Tesis",
        rubric: "",
        maxScore: 40,
      },
      {
        id: "q-202",
        sequence: 2,
        questionType: "custom",
        prompt:
          "Buat kerangka paragraf Tesis dan 2 paragraf Argumentasi lengkap dengan data/fakta singkat.",
        options: [],
        answerKey: "",
        rubric: "Kelengkapan struktur (30), kekuatan argumen faktual (30).",
        maxScore: 60,
      },
    ],
  },
];

const ASSESSMENTS_STORAGE_KEY = "hpw:e-learning:assessments:v1";
const ATTEMPTS_STORAGE_KEY = "hpw:e-learning:assessment-attempts:v1";

export function loadSharedAssessments(): AssessmentRecord[] {
  if (typeof window === "undefined") return INITIAL_ASSESSMENTS;
  try {
    const raw = window.localStorage.getItem(ASSESSMENTS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        ASSESSMENTS_STORAGE_KEY,
        JSON.stringify(INITIAL_ASSESSMENTS)
      );
      return INITIAL_ASSESSMENTS;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as AssessmentRecord[])
      : INITIAL_ASSESSMENTS;
  } catch {
    return INITIAL_ASSESSMENTS;
  }
}

export function saveSharedAssessments(records: AssessmentRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      ASSESSMENTS_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function loadAssessmentAttempts(): AssessmentAttemptRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ATTEMPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AssessmentAttemptRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveAssessmentAttempts(
  attempts: AssessmentAttemptRecord[]
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(attempts));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}
