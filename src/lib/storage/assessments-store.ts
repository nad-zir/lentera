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

export const INITIAL_ASSESSMENTS: AssessmentRecord[] = [];

const ASSESSMENTS_STORAGE_KEY = "hpw:e-learning:assessments:v2";
const ATTEMPTS_STORAGE_KEY = "hpw:e-learning:assessment-attempts:v2";

export function loadSharedAssessments(): AssessmentRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ASSESSMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AssessmentRecord[]) : [];
  } catch {
    return [];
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
