import { fetchPortalMe } from "@/lib/supabase/portal-me-cache";

export interface TeacherAssignedClass {
  id: string;
  subjectId?: string;
  subject: string;
  classGroup: string;
  level: string;
  students: number;
  chaptersCount: number;
}

const CACHE_KEY = "hpw:teacher-assignments:cache:v1";

export function getCachedTeacherAssignments(): TeacherAssignedClass[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as TeacherAssignedClass[]) : [];
  } catch {
    return [];
  }
}

export async function fetchTeacherAssignments(): Promise<TeacherAssignedClass[]> {
  const json = await fetchPortalMe();
  if (!json) return getCachedTeacherAssignments();

  const classes = json.teacherData?.classes ?? [];
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(classes));
    } catch {
      // Abaikan jika sessionStorage penuh
    }
  }
  return classes;
}
