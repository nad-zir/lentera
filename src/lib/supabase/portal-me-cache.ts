import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface PortalMePayload {
  profile?: {
    id?: string;
    full_name?: string;
    email?: string;
    role?: string;
    phone?: string | null;
    avatar_key?: string | null;
  };
  detail?: {
    employeeNumber?: string;
    gender?: string;
    birthDate?: string;
    title?: string;
  };
  teacherData?: {
    activeClassesCount: number;
    totalStudents: number;
    classes: {
      id: string;
      subjectId?: string;
      subject: string;
      classGroup: string;
      level: string;
      students: number;
      chaptersCount: number;
    }[];
  };
  studentData?: {
    classGroup: string;
    level: string;
    subjectsCount: number;
  };
  overview?: {
    students: number;
    teachers: number;
    classes: number;
    subjects: number;
  };
}

const TTL_MS = 15_000;
let cachedToken: string | null = null;
let cachedPayload: PortalMePayload | null = null;
let cachedAt = 0;
let inflightPromise: Promise<PortalMePayload | null> | null = null;

export function invalidatePortalMeCache(): void {
  cachedToken = null;
  cachedPayload = null;
  cachedAt = 0;
  inflightPromise = null;
}

export async function fetchPortalMe(
  force = false
): Promise<PortalMePayload | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;

  let { data } = await client.auth.getSession();
  let token = data.session?.access_token;
  if (!token) {
    await new Promise((r) => setTimeout(r, 250));
    const retry = await client.auth.getSession();
    token = retry.data.session?.access_token;
  }
  if (!token) return null;

  const now = Date.now();
  if (
    !force &&
    cachedPayload &&
    cachedToken === token &&
    now - cachedAt < TTL_MS
  ) {
    return cachedPayload;
  }

  if (!force && inflightPromise && cachedToken === token) {
    return inflightPromise;
  }

  cachedToken = token;
  inflightPromise = (async () => {
    try {
      const res = await fetch("/api/portal/me", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as PortalMePayload;
      cachedPayload = json;
      cachedAt = Date.now();
      return json;
    } catch {
      return null;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}
