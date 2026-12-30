import type { ValidationResult } from "./auth";

export type MaterialStatus = "draft" | "scheduled" | "published";
export type DocumentAttachmentType = "pdf" | "word" | "excel" | "powerpoint" | "image";
export type AttachmentType = DocumentAttachmentType | "youtube";

export interface MaterialAttachmentInput {
  id?: string;
  type: AttachmentType;
  title: string;
  urlOrName: string;
  mimeType?: string;
  fileSizeBytes?: number;
  previewDataUrl?: string;
  /** null/undefined = di akhir materi, 0 = sebelum paragraf 1, N >= 1 = setelah paragraf ke-N */
  insertAfterParagraph?: number | null;
}

export function splitMaterialParagraphs(content: string): string[] {
  const trimmed = content.trim();
  if (!trimmed) return [];
  const doubleBreak = trimmed
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (doubleBreak.length > 1) return doubleBreak;
  return trimmed
    .split(/\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export interface MaterialPayloadInput {
  chapterId: string;
  classGroupId: string;
  title: string;
  content: string;
  meetingNo: number;
  startAt: string;
  endAt: string;
  releaseAt: string;
  status: MaterialStatus;
  attachments: MaterialAttachmentInput[];
}

const MIME_TO_TYPE: Record<string, DocumentAttachmentType> = {
  "application/pdf": "pdf",
  "application/msword": "word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "word",
  "application/vnd.ms-excel": "excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "excel",
  "application/vnd.ms-powerpoint": "powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "powerpoint",
  "image/png": "image",
  "image/jpeg": "image",
  "image/webp": "image",
};

const EXT_TO_TYPE: Record<string, DocumentAttachmentType> = {
  pdf: "pdf",
  doc: "word",
  docx: "word",
  xls: "excel",
  xlsx: "excel",
  ppt: "powerpoint",
  pptx: "powerpoint",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
};

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB per file
const MAX_ATTACHMENTS_PER_MATERIAL = 15;

export function isValidYoutubeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtu.be"
    );
  } catch {
    return false;
  }
}

export function getYoutubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === "youtu.be") {
      const videoId = parsed.pathname.replace("/", "").trim();
      return videoId ? `https://www.youtube.com/embed/${videoId}` : null;
    }
    if (
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com"
    ) {
      const v = parsed.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (parsed.pathname.startsWith("/embed/")) {
        return `https://www.youtube.com${parsed.pathname}`;
      }
      if (parsed.pathname.startsWith("/shorts/")) {
        const id = parsed.pathname.replace("/shorts/", "").trim();
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function validateAttachmentFile(
  mimeType: string,
  sizeBytes: number,
  fileName: string = ""
): ValidationResult<DocumentAttachmentType> {
  let detected: DocumentAttachmentType | undefined = MIME_TO_TYPE[mimeType];

  if (!detected && fileName) {
    const ext = fileName.split(".").pop()?.toLowerCase() || "";
    detected = EXT_TO_TYPE[ext];
  }

  if (!detected) {
    return {
      ok: false,
      error:
        "Tipe file hanya mendukung PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint (.ppt/.pptx), atau Gambar (PNG/JPG/WEBP).",
    };
  }
  if (sizeBytes > MAX_ATTACHMENT_BYTES) {
    return {
      ok: false,
      error: "Ukuran setiap file maksimal 10 MB.",
    };
  }
  return {
    ok: true,
    data: detected,
  };
}

export function validateMaterialPayload(
  input: Partial<MaterialPayloadInput>
): ValidationResult<MaterialPayloadInput> {
  const chapterId = (input.chapterId || "").trim();
  if (!chapterId) {
    return { ok: false, error: "BAB pembelajaran wajib dipilih." };
  }

  const classGroupId = (input.classGroupId || "").trim();
  if (!classGroupId) {
    return { ok: false, error: "Kelas / rombel tujuan wajib dipilih." };
  }

  const title = (input.title || "").trim();
  if (title.length < 3 || title.length > 180) {
    return { ok: false, error: "Judul materi wajib diisi (3–180 karakter)." };
  }

  const content = (input.content || "").trim();
  if (content.length < 10) {
    return { ok: false, error: "Isi materi minimal 10 karakter." };
  }

  const meetingNo = Number(input.meetingNo || 1);
  if (!Number.isInteger(meetingNo) || meetingNo < 1 || meetingNo > 100) {
    return { ok: false, error: "Nomor pertemuan harus antara 1 sampai 100." };
  }

  const startAt = (input.startAt || "").trim();
  const endAt = (input.endAt || "").trim();
  const releaseAt = (input.releaseAt || "").trim();

  if (!startAt || !endAt || !releaseAt) {
    return { ok: false, error: "Waktu mulai, selesai, dan waktu rilis wajib diisi." };
  }

  if (new Date(endAt).getTime() < new Date(startAt).getTime()) {
    return { ok: false, error: "Waktu selesai tidak boleh lebih awal dari waktu mulai." };
  }

  const rawAttachments = Array.isArray(input.attachments) ? input.attachments : [];
  if (rawAttachments.length > MAX_ATTACHMENTS_PER_MATERIAL) {
    return {
      ok: false,
      error: `Maksimal ${MAX_ATTACHMENTS_PER_MATERIAL} lampiran per materi.`,
    };
  }

  const validatedAttachments: MaterialAttachmentInput[] = [];
  for (const att of rawAttachments) {
    if (att.type === "youtube") {
      if (!isValidYoutubeUrl(att.urlOrName)) {
        return {
          ok: false,
          error: `Tautan YouTube tidak valid: ${att.urlOrName}`,
        };
      }
      validatedAttachments.push({
        id: att.id,
        type: "youtube",
        title: (att.title || "Video Pembelajaran YouTube").trim(),
        urlOrName: att.urlOrName.trim(),
        insertAfterParagraph:
          typeof att.insertAfterParagraph === "number"
            ? att.insertAfterParagraph
            : null,
      });
    } else {
      if (att.mimeType && att.fileSizeBytes !== undefined) {
        const fileCheck = validateAttachmentFile(
          att.mimeType,
          att.fileSizeBytes,
          att.urlOrName
        );
        if (!fileCheck.ok) return fileCheck;
      }
      validatedAttachments.push({
        id: att.id,
        type: att.type,
        title: (att.title || att.urlOrName).trim(),
        urlOrName: att.urlOrName.trim(),
        mimeType: att.mimeType,
        fileSizeBytes: att.fileSizeBytes,
        previewDataUrl: att.previewDataUrl,
        insertAfterParagraph:
          typeof att.insertAfterParagraph === "number"
            ? att.insertAfterParagraph
            : null,
      });
    }
  }

  const status: MaterialStatus =
    input.status === "published" || input.status === "scheduled"
      ? input.status
      : "draft";

  return {
    ok: true,
    data: {
      chapterId,
      classGroupId,
      title,
      content,
      meetingNo,
      startAt,
      endAt,
      releaseAt,
      status,
      attachments: validatedAttachments,
    },
  };
}

export function isMaterialVisibleToStudent(
  status: MaterialStatus,
  releaseAtIso: string,
  nowMs: number = Date.now()
): boolean {
  if (status !== "published") return false;
  const releaseMs = new Date(releaseAtIso).getTime();
  if (Number.isNaN(releaseMs)) return false;
  return releaseMs <= nowMs;
}
