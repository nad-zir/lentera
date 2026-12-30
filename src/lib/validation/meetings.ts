import type { ValidationResult } from "./auth";

export type MeetingPlatform = "offline" | "zoom" | "google_meet" | "manual_url";
export type MeetingTargetType =
  | "all_users"
  | "class_group"
  | "specific_teacher"
  | "specific_student";
export type MeetingStatus = "scheduled" | "live" | "completed" | "cancelled";

export interface MeetingPayloadInput {
  title: string;
  description: string;
  platform: MeetingPlatform;
  meetingUrl: string;
  location: string;
  startAt: string;
  endAt: string;
  timezone: string;
  targetType: MeetingTargetType;
  targetValue: string;
  status: MeetingStatus;
}

export const PLATFORM_LABELS: Record<MeetingPlatform, string> = {
  offline: "Tatap Muka (Luring)",
  zoom: "Zoom Meeting",
  google_meet: "Google Meet",
  manual_url: "URL Meeting Manual",
};

export const TARGET_TYPE_LABELS: Record<MeetingTargetType, string> = {
  all_users: "Semua Guru & Siswa",
  class_group: "Kelas / Rombel Tertentu",
  specific_teacher: "Guru Tertentu",
  specific_student: "Siswa Tertentu",
};

export const MEETING_STATUS_LABELS: Record<MeetingStatus, string> = {
  scheduled: "Terjadwal",
  live: "Berlangsung",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export function isValidHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateMeetingUrl(
  platform: MeetingPlatform,
  rawUrl: string
): ValidationResult<string> {
  const trimmed = rawUrl.trim();
  if (platform === "offline") {
    return { ok: true, data: "" };
  }

  if (!isValidHttpsUrl(trimmed)) {
    return {
      ok: false,
      error: "Tautan pertemuan daring wajib menggunakan URL HTTPS yang valid.",
    };
  }

  const host = new URL(trimmed).hostname.toLowerCase();
  if (platform === "zoom" && !host.includes("zoom.us")) {
    return {
      ok: false,
      error: "Tautan Zoom harus berasal dari domain zoom.us.",
    };
  }

  if (platform === "google_meet" && host !== "meet.google.com") {
    return {
      ok: false,
      error: "Tautan Google Meet harus berasal dari meet.google.com.",
    };
  }

  return { ok: true, data: trimmed };
}

export function validateMeetingPayload(
  input: MeetingPayloadInput
): ValidationResult<MeetingPayloadInput> {
  const title = input.title.trim();
  const description = input.description.trim();
  const location = input.location.trim();
  const startAt = input.startAt.trim();
  const endAt = input.endAt.trim();
  const targetValue = input.targetValue.trim();

  if (title.length < 3 || title.length > 160) {
    return {
      ok: false,
      error: "Judul pertemuan harus antara 3 hingga 160 karakter.",
    };
  }

  const startMs = new Date(startAt).getTime();
  const endMs = new Date(endAt).getTime();
  if (!startAt || !endAt || Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return {
      ok: false,
      error: "Waktu mulai dan selesai pertemuan wajib valid.",
    };
  }

  if (endMs <= startMs) {
    return {
      ok: false,
      error: "Waktu selesai pertemuan harus setelah waktu mulai.",
    };
  }

  if (input.platform === "offline" && location.length < 3) {
    return {
      ok: false,
      error: "Lokasi pertemuan tatap muka wajib diisi (minimal 3 karakter).",
    };
  }

  const urlCheck = validateMeetingUrl(input.platform, input.meetingUrl);
  if (!urlCheck.ok) return urlCheck;

  if (input.targetType !== "all_users" && !targetValue) {
    return {
      ok: false,
      error: "Pilih atau isi target peserta sesuai kategori yang dipilih.",
    };
  }

  return {
    ok: true,
    data: {
      title,
      description,
      platform: input.platform,
      meetingUrl: urlCheck.data,
      location: input.platform === "offline" ? location : "",
      startAt,
      endAt,
      timezone: "Asia/Jakarta",
      targetType: input.targetType,
      targetValue: input.targetType === "all_users" ? "Semua Guru & Siswa" : targetValue,
      status: input.status,
    },
  };
}
