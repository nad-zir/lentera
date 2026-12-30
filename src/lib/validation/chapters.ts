import type { ValidationResult } from "./auth";

export type ChapterStatus = "draft" | "published" | "archived";

export interface ObjectiveInput {
  id?: string;
  description: string;
}

export interface ChapterInput {
  subjectId: string;
  title: string;
  description?: string;
  status?: ChapterStatus;
  objectives: ObjectiveInput[];
}

export interface ValidatedChapter {
  subjectId: string;
  title: string;
  description: string;
  status: ChapterStatus;
  objectives: { id?: string; description: string; sequence: number }[];
}

const VALID_STATUSES: ChapterStatus[] = ["draft", "published", "archived"];

export function isValidChapterStatus(value: unknown): value is ChapterStatus {
  return typeof value === "string" && VALID_STATUSES.includes(value as ChapterStatus);
}

export function validateChapterPayload(
  input: Partial<ChapterInput>
): ValidationResult<ValidatedChapter> {
  const subjectId = (input.subjectId || "").trim();
  if (!subjectId) {
    return { ok: false, error: "Mata pelajaran wajib dipilih." };
  }

  const title = (input.title || "").trim();
  if (title.length < 3 || title.length > 160) {
    return { ok: false, error: "Judul BAB wajib diisi (3–160 karakter)." };
  }

  const description = (input.description || "").trim().slice(0, 500);
  const status: ChapterStatus = isValidChapterStatus(input.status)
    ? input.status
    : "draft";

  const rawObjectives = Array.isArray(input.objectives) ? input.objectives : [];
  const cleanedObjectives = rawObjectives
    .map((item) => ({
      id: typeof item?.id === "string" ? item.id : undefined,
      description: (item?.description || "").trim(),
    }))
    .filter((item) => item.description.length > 0);

  if (cleanedObjectives.length < 1 || cleanedObjectives.length > 3) {
    return {
      ok: false,
      error: "Setiap BAB wajib memiliki 1 hingga 3 Tujuan Pembelajaran (TP).",
    };
  }

  for (let i = 0; i < cleanedObjectives.length; i += 1) {
    if (cleanedObjectives[i].description.length < 5) {
      return {
        ok: false,
        error: `TP #${i + 1} minimal 5 karakter.`,
      };
    }
    if (cleanedObjectives[i].description.length > 400) {
      return {
        ok: false,
        error: `TP #${i + 1} maksimal 400 karakter.`,
      };
    }
  }

  return {
    ok: true,
    data: {
      subjectId,
      title,
      description,
      status,
      objectives: cleanedObjectives.map((obj, idx) => ({
        id: obj.id,
        description: obj.description,
        sequence: idx + 1,
      })),
    },
  };
}
