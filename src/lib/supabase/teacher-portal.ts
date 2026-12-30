import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface TeacherAssignedClass {
  id: string;
  subject: string;
  classGroup: string;
  level: string;
  students: number;
  chaptersCount: number;
}

export async function fetchTeacherAssignments(): Promise<TeacherAssignedClass[]> {
  const client = getSupabaseBrowserClient();
  if (!client) return [];

  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return [];

  const res = await fetch("/api/portal/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];

  const json = (await res.json()) as {
    teacherData?: { classes?: TeacherAssignedClass[] };
  };
  return json.teacherData?.classes ?? [];
}
