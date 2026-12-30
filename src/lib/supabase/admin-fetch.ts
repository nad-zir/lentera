import { getSupabaseBrowserClient } from "@/lib/supabase/client";

async function getAdminToken(): Promise<string | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function fetchAdminMasterData<T>(scope: string): Promise<T | null> {
  const token = await getAdminToken();
  if (!token) return null;

  const res = await fetch(`/api/admin/master-data?scope=${encodeURIComponent(scope)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

export async function postAdminMasterData(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const token = await getAdminToken();
  if (!token) return { ok: false, error: "Sesi autentikasi tidak ditemukan." };

  const res = await fetch("/api/admin/master-data", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return res.ok ? { ok: true } : { ok: false, error: data.error || "Gagal menyimpan data." };
}

export async function deleteAdminMasterData(
  type: "student" | "teacher" | "user",
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const token = await getAdminToken();
  if (!token) return { ok: false, error: "Sesi autentikasi tidak ditemukan." };

  const res = await fetch(
    `/api/admin/master-data?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return res.ok ? { ok: true } : { ok: false, error: data.error || "Gagal menghapus data." };
}
