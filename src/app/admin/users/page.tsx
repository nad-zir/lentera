"use client";

import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  fetchAdminMasterData,
  postAdminMasterData,
  patchAdminMasterData,
  deleteAdminMasterData,
} from "@/lib/supabase/admin-fetch";
import {
  previewStudentCsvImport,
  type ImportPreviewSummary,
} from "@/lib/validation/master-data";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  Users,
  Search,
  Plus,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  UserX,
  Trash2,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import { TablePagination } from "@/components/ui/table-pagination";

const ADMIN_ROLES: UserRole[] = ["admin"];

interface ManagedUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

interface RegistrationCodeItem {
  id: string;
  role: "teacher" | "student";
  description: string;
  usageLimit: number | null;
  usedCount: number;
  active: boolean;
  createdAt: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isClearingNonAdmin, setIsClearingNonAdmin] = useState(false);
  const [regCodes, setRegCodes] = useState<RegistrationCodeItem[]>([]);
  const [newRegCode, setNewRegCode] = useState("");
  const [newRegRole, setNewRegRole] = useState<"student" | "teacher">("student");
  const [newRegDesc, setNewRegDesc] = useState("");
  const [newRegLimit, setNewRegLimit] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);

  const loadUsers = async () => {
    const data = await fetchAdminMasterData<{ users: ManagedUser[] }>("users");
    if (data?.users) setUsers(data.users);
  };

  const loadRegCodes = async () => {
    const data = await fetchAdminMasterData<{ codes: RegistrationCodeItem[] }>("registration-codes");
    if (data?.codes) setRegCodes(data.codes);
  };

  const loadAll = async (manualRefresh = false) => {
    if (manualRefresh) setIsRefreshing(true);
    try {
      await Promise.all([loadUsers(), loadRegCodes()]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll(false);
  }, []);

  const handleCreateRegCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportFeedback(null);
    const parsedLimit = newRegLimit.trim() ? Number(newRegLimit) : undefined;
    const res = await postAdminMasterData({
      type: "registration-code",
      code: newRegCode.trim(),
      role: newRegRole,
      description: newRegDesc.trim(),
      usageLimit: parsedLimit && parsedLimit > 0 ? parsedLimit : undefined,
    });
    if (!res.ok) {
      setImportError(res.error || "Gagal membuat kode pendaftaran.");
      return;
    }
    setImportFeedback(`Kode pendaftaran "${newRegCode.trim()}" berhasil dibuat untuk ${newRegRole === "teacher" ? "Guru" : "Siswa"}.`);
    setNewRegCode("");
    setNewRegDesc("");
    setNewRegLimit("");
    loadRegCodes();
  };

  const handleToggleRegCode = async (c: RegistrationCodeItem) => {
    const res = await patchAdminMasterData({
      type: "registration-code",
      id: c.id,
      active: !c.active,
    });
    if (res.ok) loadRegCodes();
  };

  const handleDeleteRegCode = async (c: RegistrationCodeItem) => {
    if (!window.confirm(`Hapus kode registrasi "${c.description}"?`)) return;
    const res = await deleteAdminMasterData("registration-code", c.id);
    if (res.ok) loadRegCodes();
  };

  const handleClearNonAdminUsers = async () => {
    const nonAdminCount = users.filter((u) => u.role !== "admin").length;
    if (nonAdminCount === 0) {
      setImportFeedback("Tidak ada akun non-admin untuk dihapus.");
      return;
    }
    const ok = window.confirm(
      `Hapus ${nonAdminCount} akun & email non-admin (guru, kepala sekolah, dan siswa) agar pengguna bisa mendaftar ulang dengan email pribadi? Akun Admin tetap dipertahankan.`
    );
    if (!ok) return;

    setIsClearingNonAdmin(true);
    setImportError(null);
    setImportFeedback(null);

    try {
      const client = getSupabaseBrowserClient();
      const sessionRes = client ? await client.auth.getSession() : null;
      const token = sessionRes?.data.session?.access_token;
      if (!token) {
        setImportError("Sesi autentikasi tidak ditemukan.");
        return;
      }

      const res = await fetch("/api/admin/master-data", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { deleted?: number; failed?: number; error?: string };
      if (!res.ok) {
        setImportError(data.error || "Gagal menghapus akun non-admin.");
        return;
      }

      setImportFeedback(
        `Berhasil menghapus ${data.deleted ?? 0} akun non-admin${data.failed ? ` (${data.failed} gagal)` : ""}.`
      );
      loadUsers();
    } catch {
      setImportError("Terjadi kesalahan saat menghapus akun non-admin.");
    } finally {
      setIsClearingNonAdmin(false);
    }
  };
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("student");

  // Import state
  const [importSummary, setImportSummary] = useState<ImportPreviewSummary | null>(null);
  const [importRawCsv, setImportRawCsv] = useState<string>("");
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safeUserPage = Math.min(currentPage, totalUserPages);
  const paginatedUsers = filteredUsers.slice(
    (safeUserPage - 1) * pageSize,
    safeUserPage * pageSize
  );

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    setImportError(null);
    setImportFeedback(null);
    const res = await postAdminMasterData({
      type: "user",
      fullName: newName.trim(),
      email: newEmail.trim().toLowerCase(),
      role: newRole,
    });
    if (!res.ok) {
      setImportError(res.error || "Gagal menambah akun pengguna.");
      return;
    }
    setNewName("");
    setNewEmail("");
    setShowAddModal(false);
    setImportFeedback("Akun pengguna berhasil dibuat.");
    loadUsers();
  };

  const handleDeleteUser = async (u: ManagedUser) => {
    if (!window.confirm(`Hapus akun "${u.fullName}" (${u.email})?`)) return;
    setImportError(null);
    const res = await deleteAdminMasterData("user", u.id);
    if (!res.ok) {
      setImportError(res.error || "Gagal menghapus akun pengguna.");
      return;
    }
    setImportFeedback(`Akun "${u.fullName}" berhasil dihapus.`);
    loadUsers();
  };

  const toggleActive = (id: string) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, isActive: !u.isActive } : u))
    );
  };

  const handleDownloadTemplate = () => {
    const header = "NIS,Nama Lengkap,Email,Jenis Kelamin (L/P),Tanggal Lahir (YYYY-MM-DD),Rombel";
    const sample1 = "2026001,Dewi Lestari,dewi.lestari@sekolah.id,P,2009-04-12,Paket C - IPS 1";
    const sample2 = "2026002,Rizky Pratama,rizky.pratama@sekolah.id,L,2008-11-03,Paket C - IPA 1";
    const csvContent = `\uFEFF${header}\n${sample1}\n${sample2}\n`;

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "template-impor-murid-pkbm.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportFeedback(null);
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    setImportRawCsv(text);
    const existingEmails = users.map((u) => u.email);
    const preview = previewStudentCsvImport(text, existingEmails, []);
    setImportSummary(preview);
  };

  const handleCommitImport = async () => {
    if (!importSummary) return;
    setImportError(null);
    setImportFeedback(null);

    const validRows = importSummary.rows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setImportError("Tidak ada baris valid yang dapat disimpan.");
      return;
    }

    const client = getSupabaseBrowserClient();
    if (client) {
      const { data: sessionData } = await client.auth.getSession();
      const token = sessionData.session?.access_token;
      if (token) {
        const res = await fetch("/api/admin/import", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: "commit", csvText: importRawCsv }),
        });
        const json = (await res.json()) as { error?: string; message?: string };
        if (!res.ok) {
          setImportError(json.error || "Gagal menyimpan data impor.");
          return;
        }
        setImportFeedback(json.message || "Impor berhasil disimpan.");
      }
    }

    setUsers((prev) => [
      ...validRows.map((r) => ({
        id: `imp-${r.rowNumber}-${Date.now()}`,
        fullName: r.data.fullName,
        email: r.data.email,
        role: "student" as UserRole,
        isActive: true,
      })),
      ...prev,
    ]);
    setImportFeedback(
      `${validRows.length} baris valid ditambahkan (${importSummary.errorCount} baris error dilewati).`
    );
    setImportSummary(null);
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          {/* Header */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Users className="w-6 h-6 text-[var(--pk-primary)]" />
                Kelola Pengguna &amp; Impor Data
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Kelola akun Admin, Guru, dan Murid serta impor data massal dengan validasi baris.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadAll(true)}
                disabled={isRefreshing}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] font-bold text-xs hover:border-[var(--pk-primary)] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 text-[var(--pk-primary)] ${isRefreshing ? "animate-spin" : ""}`} />
                {isRefreshing ? "Menyegarkan..." : "Muat Ulang"}
              </button>
              <button
                type="button"
                onClick={handleClearNonAdminUsers}
                disabled={isClearingNonAdmin}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 font-bold text-xs hover:bg-rose-100 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                {isClearingNonAdmin ? "Menghapus..." : "Hapus Akun Non-Admin"}
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] font-bold text-xs hover:border-[var(--pk-primary)] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[var(--pk-primary)]" />
                Unduh Template CSV/Excel
              </button>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="flex items-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Akun
              </button>
            </div>
          </div>

          {/* Panel Pengaturan Kode Pendaftaran Akun */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[var(--pk-primary)]" />
                  Pengaturan Kode Pendaftaran Akun (Guru &amp; Siswa)
                </h2>
                <p className="text-xs text-[var(--pk-muted)] mt-0.5">
                  Buat kode registrasi resmi agar guru dan siswa dapat mendaftar sendiri di halaman Daftar menggunakan email pribadi mereka.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateRegCode} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                minLength={4}
                value={newRegCode}
                onChange={(e) => setNewRegCode(e.target.value)}
                placeholder="Kode (cth: GURU2026)"
                className="px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-semibold text-[var(--pk-text)]"
              />
              <select
                value={newRegRole}
                onChange={(e) => setNewRegRole(e.target.value as "student" | "teacher")}
                className="px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-semibold text-[var(--pk-text)]"
              >
                <option value="student">Peran: Siswa</option>
                <option value="teacher">Peran: Guru</option>
              </select>
              <input
                type="text"
                value={newRegDesc}
                onChange={(e) => setNewRegDesc(e.target.value)}
                placeholder="Keterangan (opsional)"
                className="px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs text-[var(--pk-text)]"
              />
              <input
                type="number"
                min={1}
                value={newRegLimit}
                onChange={(e) => setNewRegLimit(e.target.value)}
                placeholder="Batas pakai (opsional)"
                className="px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs text-[var(--pk-text)]"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-xs font-bold cursor-pointer"
              >
                + Buat Kode
              </button>
            </form>

            {regCodes.length > 0 && (
              <div className="overflow-x-auto border border-[var(--pk-border)] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--pk-background)] text-[var(--pk-muted)] uppercase">
                    <tr>
                      <th className="p-3">Peran</th>
                      <th className="p-3">Keterangan</th>
                      <th className="p-3">Pemakaian</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--pk-border)]">
                    {regCodes.map((c) => (
                      <tr key={c.id}>
                        <td className="p-3 font-bold text-[var(--pk-text)]">
                          {c.role === "teacher" ? "Guru" : "Siswa"}
                        </td>
                        <td className="p-3 text-[var(--pk-muted)]">{c.description}</td>
                        <td className="p-3 font-semibold text-[var(--pk-text)]">
                          {c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : " / ∞"}
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => handleToggleRegCode(c)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                              c.active
                                ? "bg-emerald-500/15 text-emerald-600"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {c.active ? "Aktif" : "Nonaktif"}
                          </button>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteRegCode(c)}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Hapus kode"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Panel Impor Massal */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[var(--pk-primary)]" />
                  Impor Data Murid (Preview &amp; Validasi Sebelum Commit)
                </h2>
                <p className="text-xs text-[var(--pk-muted)] mt-0.5">
                  Unggah file CSV (dapat dibuka dan disimpan langsung dari Excel) untuk memeriksa error dan duplikasi sebelum disimpan.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] text-xs font-bold text-[var(--pk-text)] cursor-pointer transition-colors shrink-0">
                <Upload className="w-4 h-4 text-[var(--pk-primary)]" />
                <span>Pilih File CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {importFeedback && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{importFeedback}</span>
              </div>
            )}

            {importError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {importSummary && (
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                    <p className="text-[var(--pk-muted)] font-semibold">Total Baris</p>
                    <p className="text-lg font-extrabold text-[var(--pk-text)]">{importSummary.totalRows}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-emerald-600 font-semibold">Baris Valid</p>
                    <p className="text-lg font-extrabold text-emerald-600">{importSummary.validCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                    <p className="text-red-500 font-semibold">Baris Error</p>
                    <p className="text-lg font-extrabold text-red-500">{importSummary.errorCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <p className="text-amber-600 font-semibold">Duplikasi</p>
                    <p className="text-lg font-extrabold text-amber-600">{importSummary.duplicateCount}</p>
                  </div>
                </div>

                <div className="overflow-x-auto border border-[var(--pk-border)] rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] text-[var(--pk-muted)] uppercase font-bold">
                        <th className="p-3">Baris</th>
                        <th className="p-3">NIS</th>
                        <th className="p-3">Nama</th>
                        <th className="p-3">Email</th>
                        <th className="p-3">Rombel</th>
                        <th className="p-3">Status Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--pk-border)]">
                      {importSummary.rows.map((r) => (
                        <tr key={r.rowNumber}>
                          <td className="p-3 font-bold">#{r.rowNumber}</td>
                          <td className="p-3">{r.data.studentNumber || "-"}</td>
                          <td className="p-3 font-semibold">{r.data.fullName || "-"}</td>
                          <td className="p-3">{r.data.email || "-"}</td>
                          <td className="p-3">{r.data.classGroup || "-"}</td>
                          <td className="p-3">
                            {r.isValid ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 font-bold">
                                <CheckCircle2 className="w-3 h-3" /> Valid
                              </span>
                            ) : (
                              <span className="text-red-500 font-semibold">
                                {r.errors.join("; ")}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setImportSummary(null)}
                    className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                  >
                    Batalkan
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitImport}
                    disabled={importSummary.validCount === 0}
                    className="px-4 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold shadow disabled:opacity-50 cursor-pointer"
                  >
                    Simpan {importSummary.validCount} Baris Valid
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Filter & Daftar Pengguna */}
          <div className="bg-[var(--pk-surface)] rounded-2xl shadow-sm border border-[var(--pk-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--pk-border)] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[var(--pk-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Cari nama atau email..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-medium text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)]"
                />
              </div>

              <div className="flex items-center gap-1.5">
                {(["all", "admin", "teacher", "student"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRoleFilter(r);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      roleFilter === r
                        ? "bg-[var(--pk-primary)] text-white"
                        : "bg-[var(--pk-background)] text-[var(--pk-muted)] hover:text-[var(--pk-text)]"
                    }`}
                  >
                    {r === "all" ? "Semua" : r === "admin" ? "Admin" : r === "teacher" ? "Guru" : "Murid"}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                    <th className="p-4">Nama Lengkap</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Peran</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pk-border)] text-sm font-medium">
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-xs text-[var(--pk-muted)]">
                        Memuat data pengguna dari database...
                      </td>
                    </tr>
                  ) : paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-xs text-[var(--pk-muted)]">
                        Tidak ada akun pengguna yang sesuai.
                      </td>
                    </tr>
                  ) : (
                    paginatedUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-[var(--pk-hover)] transition-colors">
                      <td className="p-4 font-bold text-[var(--pk-text)]">{u.fullName}</td>
                      <td className="p-4 text-[var(--pk-muted)]">{u.email}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-primary)] capitalize">
                          {u.role === "teacher" ? "Guru" : u.role === "admin" ? "Admin" : "Murid"}
                        </span>
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                            u.isActive
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-red-500/15 text-red-500"
                          }`}
                        >
                          {u.isActive ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                          {u.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="p-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleActive(u.id)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
                        >
                          {u.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        {u.role !== "admin" && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            className="inline-flex items-center px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Hapus akun"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredUsers.length}
              pageSize={pageSize}
              currentPage={safeUserPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              onPageChange={setCurrentPage}
              label="pengguna"
            />
          </div>

          {/* Modal Tambah Akun */}
          {showAddModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Tambah Akun Pengguna"
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl">
                <h3 className="text-xl font-bold text-[var(--pk-text)] mb-4">Tambah Akun Pengguna</h3>
                <form onSubmit={handleAddUser} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">Email</label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">Peran</label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as UserRole)}
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    >
                      <option value="student">Murid</option>
                      <option value="teacher">Guru</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddModal(false)}
                      className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </Layout>
    </RoleGuard>
  );
}
