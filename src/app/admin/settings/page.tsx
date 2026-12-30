"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { validateSchoolSettings } from "@/lib/validation/master-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Building2, Save, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin"];
const STORAGE_KEY = "hpw:e-learning:school-settings:draft";

export default function AdminSchoolSettingsPage() {
  const [schoolName, setSchoolName] = useState("PKBM Hasta Parama Widya");
  const [npsn, setNpsn] = useState("P9990001");
  const [principalName, setPrincipalName] = useState("Drs. H. Sutrisno, M.Pd.");
  const [email, setEmail] = useState("info@pkbm-hpw.sch.id");
  const [phone, setPhone] = useState("(021) 555-0192");
  const [address, setAddress] = useState("Jl. Pendidikan No. 12, Jakarta");
  const [tagline, setTagline] = useState("Membangun Generasi Mandiri dan Berdaya Saing");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      try {
        const client = getSupabaseBrowserClient();
        if (client) {
          const { data: sessionData } = await client.auth.getSession();
          const token = sessionData.session?.access_token;
          if (token) {
            const res = await fetch("/api/admin/school-settings", {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
              const json = (await res.json()) as {
                settings?: {
                  school_name?: string;
                  npsn?: string;
                  principal_name?: string;
                  email?: string;
                  phone?: string;
                  address?: string;
                  tagline?: string;
                } | null;
              };
              if (active && json.settings) {
                setSchoolName(json.settings.school_name || "PKBM Hasta Parama Widya");
                setNpsn(json.settings.npsn || "");
                setPrincipalName(json.settings.principal_name || "");
                setEmail(json.settings.email || "");
                setPhone(json.settings.phone || "");
                setAddress(json.settings.address || "");
                setTagline(json.settings.tagline || "");
                return;
              }
            }
          }
        }

        const cached = localStorage.getItem(STORAGE_KEY);
        if (active && cached) {
          const parsed = JSON.parse(cached) as Partial<{
            schoolName: string;
            npsn: string;
            principalName: string;
            email: string;
            phone: string;
            address: string;
            tagline: string;
          }>;
          if (parsed.schoolName) setSchoolName(parsed.schoolName);
          if (parsed.npsn !== undefined) setNpsn(parsed.npsn);
          if (parsed.principalName !== undefined) setPrincipalName(parsed.principalName);
          if (parsed.email !== undefined) setEmail(parsed.email);
          if (parsed.phone !== undefined) setPhone(parsed.phone);
          if (parsed.address !== undefined) setAddress(parsed.address);
          if (parsed.tagline !== undefined) setTagline(parsed.tagline);
        }
      } catch {
        // Gunakan nilai default bila penyimpanan lokal tidak tersedia
      }
    }

    loadSettings();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const check = validateSchoolSettings({
      schoolName,
      npsn,
      address,
      email,
      phone,
      principalName,
      tagline,
    });

    if (!check.ok) {
      setError(check.error);
      return;
    }

    setIsSaving(true);
    try {
      const client = getSupabaseBrowserClient();
      if (client) {
        const { data: sessionData } = await client.auth.getSession();
        const token = sessionData.session?.access_token;
        if (token) {
          const res = await fetch("/api/admin/school-settings", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(check.data),
          });
          const json = (await res.json()) as { error?: string; message?: string };
          if (!res.ok) {
            setError(json.error || "Gagal menyimpan identitas sekolah.");
            setIsSaving(false);
            return;
          }
          setSuccess(json.message || "Identitas sekolah berhasil disimpan ke server.");
          setIsSaving(false);
          return;
        }
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(check.data));
      setSuccess("Identitas sekolah disimpan di sesi lokal (hubungkan Supabase untuk penyimpanan database).");
    } catch {
      setError("Terjadi kesalahan saat menyimpan data.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Building2 className="w-6 h-6 text-[var(--pk-primary)]" />
                Identitas &amp; Pengaturan Sekolah
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Kelola profil resmi PKBM Hasta Parama Widya yang tampil pada laporan dan rapor.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSave}
            className="bg-[var(--pk-surface)] p-6 md:p-8 rounded-2xl shadow-sm border border-[var(--pk-border)] space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5">
                  Nama Sekolah / PKBM
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5">
                  NPSN
                </label>
                <input
                  type="text"
                  value={npsn}
                  onChange={(e) => setNpsn(e.target.value)}
                  placeholder="Contoh: P9990001"
                  className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5">
                  Kepala PKBM
                </label>
                <input
                  type="text"
                  value={principalName}
                  onChange={(e) => setPrincipalName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5">
                  Email Resmi
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5">
                  Nomor Telepon
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5">
                  Tagline Sekolah
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5">
                Alamat Lengkap
              </label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={3}
                className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium resize-none"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white font-bold text-sm shadow-md transition-all disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{isSaving ? "Menyimpan..." : "Simpan Identitas Sekolah"}</span>
              </button>
            </div>
          </form>
        </div>
      </Layout>
    </RoleGuard>
  );
}
