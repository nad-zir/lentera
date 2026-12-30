import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface TeacherAssignedClass {
  id: string;
  subject: string;
  classGroup: string;
  level: string;
  students: number;
  chaptersCount: number;
}

const CACHE_KEY = "hpw:teacher-assignments-cache:v1";
const CACHE_TTL_MS = 60_000;

let memCache: { userId: string; ts: number; classes: TeacherAssignedClass[] } | null = null;

export async function fetchTeacherAssignments(): Promise<TeacherAssignedClass[]> {
  const client = getSupabaseBrowserClient();
  if (!client) return [];

  const { data } = await client.auth.getSession();
  const session = data.session;
  const token = session?.access_token;
  const userId = session?.user?.id;
  if (!token || !userId) return [];

  const now = Date.now();
  if (memCache && memCache.userId === userId && now - memCache.ts < CACHE_TTL_MS) {
    return memCache.classes;
  }

  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          userId?: string;
          ts?: number;
          classes?: TeacherAssignedClass[];
        };
        if (
          parsed.userId === userId &&
          typeof parsed.ts === "number" &&
          now - parsed.ts < CACHE_TTL_MS &&
          Array.isArray(parsed.classes)
        ) {
          memCache = { userId, ts: parsed.ts, classes: parsed.classes };
          return parsed.classes;
        }
      }
    } catch {
      // Abaikan error sessionStorage
    }
  }

  const res = await fetch("/api/portal/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];

  const json = (await res.json()) as {
    teacherData?: { classes?: TeacherAssignedClass[] };
  };
  const classes = json.teacherData?.classes ?? [];
  memCache = { userId, ts: now, classes };
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ userId, ts: now, classes }));
    } catch {
      // Abaikan jika sessionStorage penuh
    }
  }
  return classes;
}
