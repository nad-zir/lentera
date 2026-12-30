import type { ValidationResult } from "./auth";

export type ReportCardStatus = "draft" | "published";

export interface GradePayload {
  studentId: string;
  subjectId: string;
  classGroupId: string;
  taskScore: number;
  midtermScore: number;
  finalExamScore: number;
  notes?: string;
}

export interface ValidatedGradePayload {
  studentId: string;
  subjectId: string;
  classGroupId: string;
  taskScore: number;
  midtermScore: number;
  finalExamScore: number;
  finalScore: number;
  predicate: string;
  notes: string;
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

export function calculateFinalScore(
  taskScore: number,
  midtermScore: number,
  finalExamScore: number
): number {
  const t = clampScore(taskScore);
  const m = clampScore(midtermScore);
  const f = clampScore(finalExamScore);
  // Bobot standar PKBM: 30% Tugas, 30% UTS, 40% UAS
  return Math.round(t * 0.3 + m * 0.3 + f * 0.4);
}

export function getGradePredicate(score: number): string {
  const s = clampScore(score);
  if (s >= 90) return "A";
  if (s >= 85) return "A-";
  if (s >= 80) return "B+";
  if (s >= 75) return "B";
  if (s >= 70) return "C";
  return "D";
}

export function validateGradePayload(
  input: Partial<GradePayload>
): ValidationResult<ValidatedGradePayload> {
  const studentId = (input.studentId || "").trim();
  const subjectId = (input.subjectId || "").trim();
  const classGroupId = (input.classGroupId || "").trim();

  if (!studentId || !subjectId || !classGroupId) {
    return {
      ok: false,
      error: "Identitas siswa, mata pelajaran, dan kelas wajib diisi.",
    };
  }

  const rawTask = Number(input.taskScore);
  const rawMidterm = Number(input.midtermScore);
  const rawFinalExam = Number(input.finalExamScore);

  for (const [label, val] of [
    ["Nilai Tugas", rawTask],
    ["Nilai UTS", rawMidterm],
    ["Nilai UAS", rawFinalExam],
  ] as const) {
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      return {
        ok: false,
        error: `${label} harus berupa angka antara 0 hingga 100.`,
      };
    }
  }

  const taskScore = clampScore(rawTask);
  const midtermScore = clampScore(rawMidterm);
  const finalExamScore = clampScore(rawFinalExam);
  const finalScore = calculateFinalScore(taskScore, midtermScore, finalExamScore);
  const predicate = getGradePredicate(finalScore);
  const notes = (input.notes || "").trim().slice(0, 500);

  return {
    ok: true,
    data: {
      studentId,
      subjectId,
      classGroupId,
      taskScore,
      midtermScore,
      finalExamScore,
      finalScore,
      predicate,
      notes,
    },
  };
}
