import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export async function fetchAdminMasterData<T>(scope: string): Promise<T | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;

  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;

  const res = await fetch(`/api/admin/master-data?scope=${encodeURIComponent(scope)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}
