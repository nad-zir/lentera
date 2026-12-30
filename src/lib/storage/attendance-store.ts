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

const ATTENDANCE_STORAGE_KEY = "hpw:e-learning:teacher-attendance:v3";

export function loadTeacherAttendance(): TeacherAttendanceRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ATTENDANCE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as TeacherAttendanceRecord[]) : [];
  } catch {
    return [];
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
