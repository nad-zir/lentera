import { getSupabaseBrowserClient } from "@/lib/supabase/client";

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
  const client = getSupabaseBrowserClient();
  if (!client) return getCachedTeacherAssignments();

  let { data } = await client.auth.getSession();
  let token = data.session?.access_token;

  if (!token) {
    // Tunggu sebentar jika sesi Supabase sedang dipulihkan saat page load
    await new Promise((r) => setTimeout(r, 350));
    const retry = await client.auth.getSession();
    token = retry.data.session?.access_token;
  }

  if (!token) return getCachedTeacherAssignments();

  const res = await fetch("/api/portal/me", {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return getCachedTeacherAssignments();

  const json = (await res.json()) as {
    teacherData?: { classes?: TeacherAssignedClass[] };
  };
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
