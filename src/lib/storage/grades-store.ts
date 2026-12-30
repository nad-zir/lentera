"use client";

import {
  calculateFinalScore,
  getGradePredicate,
  type ReportCardStatus,
} from "@/lib/validation/grades";

export interface StudentGradeRecord {
  id: string;
  studentName: string;
  classGroup: string;
  subject: string;
  teacherName: string;
  taskScore: number;
  midtermScore: number;
  finalExamScore: number;
  finalScore: number;
  predicate: string;
  feedback: string;
}

export interface ReportCardSummaryRecord {
  id: string;
  studentName: string;
  classGroup: string;
  semesterLabel: string;
  status: ReportCardStatus;
  homeroomNote: string;
  publishedAt?: string;
}

export const INITIAL_GRADE_RECORDS: StudentGradeRecord[] = [
  {
    id: "grd-1",
    studentName: "Budi Santoso",
    classGroup: "Paket C - IPS 1",
    subject: "Matematika",
    teacherName: "Drs. H. Ahmad Fauzi",
    taskScore: 88,
    midtermScore: 85,
    finalExamScore: 87,
    finalScore: calculateFinalScore(88, 85, 87),
    predicate: getGradePredicate(calculateFinalScore(88, 85, 87)),
    feedback: "Pemahaman konsep aljabar sudah sangat baik.",
  },
  {
    id: "grd-2",
    studentName: "Rama Wijaya",
    classGroup: "Paket C - IPS 1",
    subject: "Matematika",
    teacherName: "Drs. H. Ahmad Fauzi",
    taskScore: 80,
    midtermScore: 78,
    finalExamScore: 79,
    finalScore: calculateFinalScore(80, 78, 79),
    predicate: getGradePredicate(calculateFinalScore(80, 78, 79)),
    feedback: "Perlu latihan tambahan pada soal pertidaksamaan.",
  },
  {
    id: "grd-3",
    studentName: "Budi Santoso",
    classGroup: "Paket C - IPS 1",
    subject: "Bahasa Indonesia",
    teacherName: "Siti Aminah, M.Pd.",
    taskScore: 84,
    midtermScore: 86,
    finalExamScore: 85,
    finalScore: calculateFinalScore(84, 86, 85),
    predicate: getGradePredicate(calculateFinalScore(84, 86, 85)),
    feedback: "Penulisan teks eksposisi terstruktur rapi.",
  },
  {
    id: "grd-4",
    studentName: "Budi Santoso",
    classGroup: "Paket C - IPS 1",
    subject: "Ilmu Pengetahuan Sosial",
    teacherName: "Dra. Nur Indah",
    taskScore: 92,
    midtermScore: 90,
    finalExamScore: 94,
    finalScore: calculateFinalScore(92, 90, 94),
    predicate: getGradePredicate(calculateFinalScore(92, 90, 94)),
    feedback: "Aktif berdiskusi dan ketuntasan modul 100%.",
  },
  {
    id: "grd-5",
    studentName: "Siti Rahmawati",
    classGroup: "Paket C - IPA 1",
    subject: "Matematika",
    teacherName: "Drs. H. Ahmad Fauzi",
    taskScore: 92,
    midtermScore: 90,
    finalExamScore: 91,
    finalScore: calculateFinalScore(92, 90, 91),
    predicate: getGradePredicate(calculateFinalScore(92, 90, 91)),
    feedback: "Konsisten dan teliti dalam langkah penyelesaian.",
  },
];

export const INITIAL_REPORT_CARDS: ReportCardSummaryRecord[] = [
  {
    id: "rc-budi",
    studentName: "Budi Santoso",
    classGroup: "Paket C - IPS 1",
    semesterLabel: "Semester Genap 2026/2027",
    status: "published",
    homeroomNote: "Pertahankan kedisiplinan belajar dan partisipasi aktif di kelas daring.",
    publishedAt: "2026-12-29T10:00",
  },
  {
    id: "rc-rama",
    studentName: "Rama Wijaya",
    classGroup: "Paket C - IPS 1",
    semesterLabel: "Semester Genap 2026/2027",
    status: "draft",
    homeroomNote: "Tingkatkan ketuntasan latihan soal sebelum ujian akhir.",
  },
];

const GRADES_STORAGE_KEY = "hpw:e-learning:grades:v2";
const REPORT_CARDS_STORAGE_KEY = "hpw:e-learning:report-cards:v1";

export function loadSharedGrades(): StudentGradeRecord[] {
  if (typeof window === "undefined") return INITIAL_GRADE_RECORDS;
  try {
    const raw = window.localStorage.getItem(GRADES_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        GRADES_STORAGE_KEY,
        JSON.stringify(INITIAL_GRADE_RECORDS)
      );
      return INITIAL_GRADE_RECORDS;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as StudentGradeRecord[])
      : INITIAL_GRADE_RECORDS;
  } catch {
    return INITIAL_GRADE_RECORDS;
  }
}

export function saveSharedGrades(records: StudentGradeRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GRADES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function loadSharedReportCards(): ReportCardSummaryRecord[] {
  if (typeof window === "undefined") return INITIAL_REPORT_CARDS;
  try {
    const raw = window.localStorage.getItem(REPORT_CARDS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        REPORT_CARDS_STORAGE_KEY,
        JSON.stringify(INITIAL_REPORT_CARDS)
      );
      return INITIAL_REPORT_CARDS;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as ReportCardSummaryRecord[])
      : INITIAL_REPORT_CARDS;
  } catch {
    return INITIAL_REPORT_CARDS;
  }
}

export function saveSharedReportCards(records: ReportCardSummaryRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      REPORT_CARDS_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}
