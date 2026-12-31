import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  fetchWithMemoryCache,
  invalidateMemoryCache,
} from "@/lib/supabase/client-cache";

async function getAdminToken(): Promise<string | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function fetchAdminMasterData<T>(
  scope: string,
  force = false
): Promise<T | null> {
  const token = await getAdminToken();
  if (!token) return null;

  return fetchWithMemoryCache<T>(
    `admin:${scope}`,
    async () => {
      const res = await fetch(
        `/api/admin/master-data?scope=${encodeURIComponent(scope)}`,
        {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!res.ok) return null;
      return (await res.json()) as T;
    },
    { force }
  );
}

export async function postAdminMasterData(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string; imported?: number; failed?: number }> {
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
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    imported?: number;
    failed?: number;
  };
  if (res.ok) invalidateMemoryCache("admin:");
  return res.ok
    ? { ok: true, imported: data.imported, failed: data.failed }
    : { ok: false, error: data.error || "Gagal menyimpan data." };
}

export async function patchAdminMasterData(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const token = await getAdminToken();
  if (!token) return { ok: false, error: "Sesi autentikasi tidak ditemukan." };

  const res = await fetch("/api/admin/master-data", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.ok) invalidateMemoryCache("admin:");
  return res.ok ? { ok: true } : { ok: false, error: data.error || "Gagal memperbarui data." };
}

export function parseCsvRecords(csvText: string): Record<string, string>[] {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if ((ch === "," || ch === ";") && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = parseLine(line);
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] ?? "";
    });
    return rec;
  });
}

export function downloadCsvFile(filename: string, headers: string[], rows: string[][]): void {
  const escape = (val: string) => {
    const s = String(val ?? "");
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const content =
    [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function deleteAdminMasterData(
  type: "student" | "teacher" | "user" | "subject" | "assignment" | "registration-code",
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
