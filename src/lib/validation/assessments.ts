import type { ValidationResult } from "./auth";

export type AssessmentType =
  | "daily"
  | "chapter_summative"
  | "midterm"
  | "final";

export type QuestionType =
  | "multiple_choice"
  | "short_answer"
  | "essay"
  | "custom";

export type AssessmentStatus = "draft" | "published" | "closed";
export type AttemptStatus = "in_progress" | "submitted" | "graded";

export interface AssessmentQuestionInput {
  id: string;
  sequence: number;
  questionType: QuestionType;
  prompt: string;
  imageDataUrl?: string;
  options: string[];
  answerKey: string;
  rubric: string;
  maxScore: number;
}

const QUESTION_TYPE_WEIGHTS: Record<QuestionType, number> = {
  multiple_choice: 1,
  short_answer: 2,
  custom: 3,
  essay: 4,
};

/**
 * Menghitung skor maksimal tiap soal secara otomatis berdasarkan jenis dan jumlah soal.
 * Pilihan Ganda memiliki bobot terkecil, sedangkan Uraian memiliki bobot tertinggi.
 */
export function distributeQuestionScores(
  questions: AssessmentQuestionInput[],
  totalMax: number = 100
): AssessmentQuestionInput[] {
  if (questions.length === 0) return [];
  const totalWeight = questions.reduce(
    (sum, q) => sum + (QUESTION_TYPE_WEIGHTS[q.questionType] ?? 1),
    0
  );
  if (totalWeight <= 0) return questions;

  let assigned = 0;
  const raw = questions.map((q, idx) => {
    const w = QUESTION_TYPE_WEIGHTS[q.questionType] ?? 1;
    if (idx === questions.length - 1) {
      return { ...q, maxScore: Math.max(1, totalMax - assigned) };
    }
    const score = Math.max(1, Math.round((w / totalWeight) * totalMax));
    assigned += score;
    return { ...q, maxScore: score };
  });
  return raw;
}

export interface AssessmentPayloadInput {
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

export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  daily: "Tugas Harian",
  chapter_summative: "Sumatif per BAB",
  midterm: "Tengah Semester (UTS)",
  final: "Akhir Semester (UAS)",
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: "Pilihan Ganda",
  short_answer: "Isian Singkat",
  essay: "Uraian",
  custom: "Custom / Proyek",
};

export function validateAssessmentPayload(
  input: AssessmentPayloadInput
): ValidationResult<AssessmentPayloadInput> {
  const title = input.title.trim();
  const description = input.description.trim();
  const classGroup = input.classGroup.trim();
  const subject = input.subject.trim();
  const dueAt = input.dueAt.trim();

  if (title.length < 3 || title.length > 160) {
    return {
      ok: false,
      error: "Judul asesmen harus antara 3 hingga 160 karakter.",
    };
  }

  if (!classGroup || !subject) {
    return {
      ok: false,
      error: "Kelas tujuan dan mata pelajaran wajib dipilih.",
    };
  }

  if (!dueAt || Number.isNaN(new Date(dueAt).getTime())) {
    return {
      ok: false,
      error: "Batas waktu pengumpulan tidak valid.",
    };
  }

  if (!Array.isArray(input.questions) || input.questions.length === 0) {
    return {
      ok: false,
      error: "Tambahkan minimal 1 soal pada asesmen.",
    };
  }

  const normalizedQuestions: AssessmentQuestionInput[] = [];
  for (let i = 0; i < input.questions.length; i += 1) {
    const q = input.questions[i];
    const prompt = (q.prompt || "").trim();
    const maxScore = Number(q.maxScore);

    if (prompt.length < 3) {
      return {
        ok: false,
        error: `Pertanyaan soal nomor ${i + 1} minimal 3 karakter.`,
      };
    }

    if (!Number.isFinite(maxScore) || maxScore <= 0 || maxScore > 1000) {
      return {
        ok: false,
        error: `Skor maksimal soal nomor ${i + 1} harus antara 1 hingga 1000.`,
      };
    }

    if (q.questionType === "multiple_choice") {
      const cleanOptions = (q.options || [])
        .map((opt) => opt.trim())
        .filter(Boolean);
      if (cleanOptions.length < 2) {
        return {
          ok: false,
          error: `Soal Pilihan Ganda nomor ${i + 1} minimal memiliki 2 opsi jawaban.`,
        };
      }
      const key = (q.answerKey || "").trim();
      if (!cleanOptions.includes(key)) {
        return {
          ok: false,
          error: `Pilih kunci jawaban yang valid untuk soal Pilihan Ganda nomor ${i + 1}.`,
        };
      }
      normalizedQuestions.push({
        id: q.id || `q-${Date.now()}-${i}`,
        sequence: i + 1,
        questionType: "multiple_choice",
        prompt,
        options: cleanOptions,
        answerKey: key,
        rubric: (q.rubric || "").trim(),
        maxScore,
      });
    } else if (q.questionType === "short_answer") {
      const key = (q.answerKey || "").trim();
      if (!key) {
        return {
          ok: false,
          error: `Isi kunci jawaban untuk soal Isian Singkat nomor ${i + 1}.`,
        };
      }
      normalizedQuestions.push({
        id: q.id || `q-${Date.now()}-${i}`,
        sequence: i + 1,
        questionType: "short_answer",
        prompt,
        options: [],
        answerKey: key,
        rubric: (q.rubric || "").trim(),
        maxScore,
      });
    } else {
      const rubric = (q.rubric || "").trim();
      if (rubric.length < 3) {
        return {
          ok: false,
          error: `Isi rubrik/kriteria penilaian untuk soal ${QUESTION_TYPE_LABELS[q.questionType]} nomor ${i + 1}.`,
        };
      }
      normalizedQuestions.push({
        id: q.id || `q-${Date.now()}-${i}`,
        sequence: i + 1,
        questionType: q.questionType,
        prompt,
        options: [],
        answerKey: "",
        rubric,
        maxScore,
      });
    }
  }

  return {
    ok: true,
    data: {
      title,
      description,
      assessmentType: input.assessmentType,
      classGroup,
      subject,
      chapterTitle: input.chapterTitle?.trim() || undefined,
      shuffleQuestions: Boolean(input.shuffleQuestions),
      dueAt,
      status: input.status,
      questions: normalizedQuestions,
    },
  };
}

export interface AutoGradeSummary {
  autoScore: number;
  totalMaxScore: number;
  objectiveMaxScore: number;
  pendingManualCount: number;
  nextStatus: AttemptStatus;
}

export function gradeObjectiveQuestions(
  questions: AssessmentQuestionInput[],
  answers: Record<string, string>
): AutoGradeSummary {
  let autoScore = 0;
  let totalMaxScore = 0;
  let objectiveMaxScore = 0;
  let pendingManualCount = 0;

  for (const q of questions) {
    totalMaxScore += q.maxScore;
    const rawAnswer = (answers[q.id] || "").trim();

    if (q.questionType === "multiple_choice") {
      objectiveMaxScore += q.maxScore;
      if (rawAnswer && rawAnswer === q.answerKey.trim()) {
        autoScore += q.maxScore;
      }
    } else if (q.questionType === "short_answer") {
      objectiveMaxScore += q.maxScore;
      const acceptedKeys = q.answerKey
        .split("|")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (rawAnswer && acceptedKeys.includes(rawAnswer.toLowerCase())) {
        autoScore += q.maxScore;
      }
    } else {
      pendingManualCount += 1;
    }
  }

  return {
    autoScore,
    totalMaxScore,
    objectiveMaxScore,
    pendingManualCount,
    nextStatus: pendingManualCount === 0 ? "graded" : "submitted",
  };
}
