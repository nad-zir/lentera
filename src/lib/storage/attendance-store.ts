"use client";

import type { AttendanceType } from "@/lib/validation/attendance";

export interface TeacherAttendanceRecord {
  id: string;
  teacherName: string;
  attendanceType: AttendanceType;
  selfieDataUrl: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  notes: string;
  recordedAt: string;
}

const SAMPLE_SELFIE_SVG =
  "data:image/svg+xml;base64," +
  (typeof btoa === "function"
    ? btoa(
        '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="20" fill="#065f46"/><circle cx="80" cy="60" r="26" fill="#d1fae5"/><path d="M34 138c6-26 26-38 46-38s40 12 46 38" fill="#d1fae5"/></svg>'
      )
    : "");

export const INITIAL_TEACHER_ATTENDANCE: TeacherAttendanceRecord[] = [
  {
    id: "pres-1",
    teacherName: "Drs. H. Ahmad Fauzi",
    attendanceType: "check_in",
    selfieDataUrl: SAMPLE_SELFIE_SVG,
    latitude: -6.208763,
    longitude: 106.845599,
    accuracyMeters: 18,
    notes: "Hadir mengajar Matematika Paket C",
    recordedAt: "2026-12-30T07:45",
  },
  {
    id: "pres-2",
    teacherName: "Siti Aminah, M.Pd.",
    attendanceType: "check_in",
    selfieDataUrl: SAMPLE_SELFIE_SVG,
    latitude: -6.21462,
    longitude: 106.84513,
    accuracyMeters: 24,
    notes: "Sesi Bahasa Indonesia daring",
    recordedAt: "2026-12-30T08:05",
  },
];

const ATTENDANCE_STORAGE_KEY = "hpw:e-learning:teacher-attendance:v2";

export function loadTeacherAttendance(): TeacherAttendanceRecord[] {
  if (typeof window === "undefined") return INITIAL_TEACHER_ATTENDANCE;
  try {
    const raw = window.localStorage.getItem(ATTENDANCE_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        ATTENDANCE_STORAGE_KEY,
        JSON.stringify(INITIAL_TEACHER_ATTENDANCE)
      );
      return INITIAL_TEACHER_ATTENDANCE;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as TeacherAttendanceRecord[])
      : INITIAL_TEACHER_ATTENDANCE;
  } catch {
    return INITIAL_TEACHER_ATTENDANCE;
  }
}

export function saveTeacherAttendance(
  records: TeacherAttendanceRecord[]
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Abaikan jika localStorage penuh
  }
}
