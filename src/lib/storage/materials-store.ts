"use client";

import type {
  MaterialAttachmentInput,
  MaterialStatus,
} from "@/lib/validation/materials";

export interface ChapterOption {
  id: string;
  title: string;
  subject: string;
  objectives: { id: string; sequence: number; description: string }[];
}

export interface MaterialRecord {
  id: string;
  chapterId: string;
  chapterTitle: string;
  subject: string;
  classGroup: string;
  title: string;
  content: string;
  meetingNo: number;
  startAt: string;
  endAt: string;
  releaseAt: string;
  status: MaterialStatus;
  objectives: { id: string; sequence: number; description: string }[];
  attachments: MaterialAttachmentInput[];
}

export const CHAPTER_OPTIONS: ChapterOption[] = [
  {
    id: "ch-1",
    title: "BAB 1: Persamaan & Pertidaksamaan Linear",
    subject: "Matematika",
    objectives: [
      { id: "tp-1", sequence: 1, description: "Menentukan himpunan penyelesaian persamaan linear satu variabel." },
      { id: "tp-2", sequence: 2, description: "Menyelesaikan masalah kontekstual menggunakan pertidaksamaan linear." },
    ],
  },
  {
    id: "ch-2",
    title: "BAB 2: Turunan Fungsi Aljabar",
    subject: "Matematika",
    objectives: [
      { id: "tp-3", sequence: 1, description: "Memahami definisi turunan fungsi sebagai laju perubahan." },
      { id: "tp-4", sequence: 2, description: "Menentukan turunan pertama fungsi aljabar sederhana." },
      { id: "tp-5", sequence: 3, description: "Menentukan titik stasioner fungsi aljabar." },
    ],
  },
  {
    id: "ch-3",
    title: "BAB 1: Struktur Teks Eksposisi",
    subject: "Bahasa Indonesia",
    objectives: [
      { id: "tp-6", sequence: 1, description: "Mengidentifikasi struktur dan kaidah kebahasaan teks eksposisi." },
    ],
  },
];

export const CLASS_GROUPS = ["Paket C - IPS 1", "Paket C - IPA 1", "Paket B - Kelas 9"];

export const INITIAL_MATERIALS: MaterialRecord[] = [
  {
    id: "mat-1",
    chapterId: "ch-1",
    chapterTitle: "BAB 1: Persamaan & Pertidaksamaan Linear",
    subject: "Matematika",
    classGroup: "Paket C - IPS 1",
    title: "Pengantar Persamaan Linear Satu Variabel",
    content:
      "Pelajari konsep dasar kesetaraan dua ruas, pindah ruas, dan contoh soal cerita sehari-hari.\n\n1. Bentuk umum: ax + b = c dengan a ≠ 0.\n2. Kedua ruas dapat ditambah, dikurang, dikali, atau dibagi bilangan yang sama tanpa mengubah himpunan penyelesaian.\n3. Kerjakan latihan mandiri pada dokumen modul terlampir sebelum pertemuan daring.",
    meetingNo: 1,
    startAt: "2026-12-28T09:00",
    endAt: "2026-12-28T10:30",
    releaseAt: "2026-12-28T08:00",
    status: "published",
    objectives: CHAPTER_OPTIONS[0].objectives,
    attachments: [
      {
        id: "att-1",
        type: "pdf",
        title: "modul-plsv-bab1.pdf",
        urlOrName: "modul-plsv-bab1.pdf",
        insertAfterParagraph: null,
      },
      {
        id: "att-2",
        type: "word",
        title: "lembar-kerja-plsv.docx",
        urlOrName: "lembar-kerja-plsv.docx",
        insertAfterParagraph: 2,
      },
      {
        id: "att-3",
        type: "youtube",
        title: "Video Pembelajaran Persamaan Linear",
        urlOrName: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        insertAfterParagraph: 1,
      },
    ],
  },
  {
    id: "mat-2",
    chapterId: "ch-3",
    chapterTitle: "BAB 1: Struktur Teks Eksposisi",
    subject: "Bahasa Indonesia",
    classGroup: "Paket C - IPS 1",
    title: "Menyusun Kerangka Teks Eksposisi",
    content:
      "Identifikasi tesis, rangkaian argumen berbasis fakta, dan penegasan ulang pada artikel ilmiah populer.\n\nUnduh contoh presentasi PowerPoint di bawah ini untuk melihat struktur paragraf yang baik.",
    meetingNo: 2,
    startAt: "2026-12-29T10:30",
    endAt: "2026-12-29T12:00",
    releaseAt: "2026-12-28T09:00",
    status: "published",
    objectives: CHAPTER_OPTIONS[2].objectives,
    attachments: [
      {
        id: "att-4",
        type: "powerpoint",
        title: "materi-teks-eksposisi.pptx",
        urlOrName: "materi-teks-eksposisi.pptx",
      },
    ],
  },
  {
    id: "mat-future",
    chapterId: "ch-2",
    chapterTitle: "BAB 2: Turunan Fungsi Aljabar",
    subject: "Matematika",
    classGroup: "Paket C - IPS 1",
    title: "Materi Terjadwal Masa Depan (Belum Dirilis)",
    content: "Materi ini belum boleh tampil di akun murid sebelum waktu rilis tercapai.",
    meetingNo: 3,
    startAt: "2099-01-01T09:00",
    endAt: "2099-01-01T10:30",
    releaseAt: "2099-01-01T08:00",
    status: "scheduled",
    objectives: CHAPTER_OPTIONS[1].objectives,
    attachments: [],
  },
  {
    id: "mat-other-class",
    chapterId: "ch-2",
    chapterTitle: "BAB 2: Turunan Fungsi Aljabar",
    subject: "Matematika",
    classGroup: "Paket C - IPA 1",
    title: "Aturan Pangkat Turunan Fungsi (Khusus IPA 1)",
    content: "Materi khusus untuk rombel Paket C - IPA 1. Tidak tampil untuk murid Paket C - IPS 1.",
    meetingNo: 1,
    startAt: "2026-12-28T09:00",
    endAt: "2026-12-28T10:30",
    releaseAt: "2026-12-28T08:00",
    status: "published",
    objectives: CHAPTER_OPTIONS[1].objectives,
    attachments: [],
  },
];

const MATERIALS_STORAGE_KEY = "hpw:e-learning:materials:v1";

export function loadSharedMaterials(): MaterialRecord[] {
  if (typeof window === "undefined") return INITIAL_MATERIALS;
  try {
    const raw = window.localStorage.getItem(MATERIALS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        MATERIALS_STORAGE_KEY,
        JSON.stringify(INITIAL_MATERIALS)
      );
      return INITIAL_MATERIALS;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed as MaterialRecord[];
    }
    return INITIAL_MATERIALS;
  } catch {
    return INITIAL_MATERIALS;
  }
}

export function saveSharedMaterials(materials: MaterialRecord[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(MATERIALS_STORAGE_KEY, JSON.stringify(materials));
    return true;
  } catch {
    // Jika kuota localStorage penuh (mis. previewDataUrl terlalu besar), simpan tanpa dataUrl
    try {
      const stripped = materials.map((m) => ({
        ...m,
        attachments: m.attachments.map((a) => ({
          ...a,
          previewDataUrl: undefined,
        })),
      }));
      window.localStorage.setItem(MATERIALS_STORAGE_KEY, JSON.stringify(stripped));
      return true;
    } catch {
      return false;
    }
  }
}
