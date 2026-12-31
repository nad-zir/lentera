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

export const CHAPTER_OPTIONS: ChapterOption[] = [];
export const CLASS_GROUPS: string[] = [];
export const INITIAL_MATERIALS: MaterialRecord[] = [];

const MATERIALS_STORAGE_KEY = "hpw:e-learning:materials:v2";

export function loadSharedMaterials(): MaterialRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MATERIALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MaterialRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSharedMaterials(records: MaterialRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MATERIALS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Abaikan jika localStorage penuh
  }
}
