"use client";

import type {
  MeetingPlatform,
  MeetingStatus,
  MeetingTargetType,
} from "@/lib/validation/meetings";

export interface MeetingRecord {
  id: string;
  creatorName: string;
  creatorRole: "admin" | "teacher";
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

export const INITIAL_MEETINGS: MeetingRecord[] = [
  {
    id: "mtg-1",
    creatorName: "Drs. H. Ahmad Fauzi",
    creatorRole: "teacher",
    title: "Matematika Wajib Paket C — Pembahasan Persamaan Linear",
    description: "Sesi tanya jawab dan pembahasan latihan soal BAB 1.",
    platform: "zoom",
    meetingUrl: "https://us02web.zoom.us/j/81234567890",
    location: "",
    startAt: "2026-12-30T09:00",
    endAt: "2026-12-30T11:30",
    timezone: "Asia/Jakarta",
    targetType: "class_group",
    targetValue: "Paket C - IPS 1",
    status: "live",
  },
  {
    id: "mtg-2",
    creatorName: "Admin PKBM",
    creatorRole: "admin",
    title: "Sosialisasi Jadwal Ujian Semester Genap",
    description: "Wajib diikuti seluruh guru dan peserta didik Paket A, B, dan C.",
    platform: "google_meet",
    meetingUrl: "https://meet.google.com/abc-defg-hij",
    location: "",
    startAt: "2027-01-03T13:00",
    endAt: "2027-01-03T14:30",
    timezone: "Asia/Jakarta",
    targetType: "all_users",
    targetValue: "Semua Guru & Siswa",
    status: "scheduled",
  },
  {
    id: "mtg-3",
    creatorName: "Siti Aminah, M.Pd.",
    creatorRole: "teacher",
    title: "Bimbingan Menulis Teks Eksposisi (Tatap Muka)",
    description: "Bawa draf kerangka paragraf yang sudah dikerjakan.",
    platform: "offline",
    meetingUrl: "",
    location: "Ruang Kelas 2B — Gedung PKBM Hasta Parama Widya",
    startAt: "2027-01-05T10:00",
    endAt: "2027-01-05T11:30",
    timezone: "Asia/Jakarta",
    targetType: "class_group",
    targetValue: "Paket C - IPS 1",
    status: "scheduled",
  },
];

const MEETINGS_STORAGE_KEY = "hpw:e-learning:meetings:v1";

export function loadSharedMeetings(): MeetingRecord[] {
  if (typeof window === "undefined") return INITIAL_MEETINGS;
  try {
    const raw = window.localStorage.getItem(MEETINGS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        MEETINGS_STORAGE_KEY,
        JSON.stringify(INITIAL_MEETINGS)
      );
      return INITIAL_MEETINGS;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MeetingRecord[]) : INITIAL_MEETINGS;
  } catch {
    return INITIAL_MEETINGS;
  }
}

export function saveSharedMeetings(records: MeetingRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MEETINGS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}
