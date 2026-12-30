"use client";

import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  fetchAdminMasterData,
  postAdminMasterData,
  deleteAdminMasterData,
} from "@/lib/supabase/admin-fetch";
import { Users, ArrowRightLeft, Search, Plus, Trash2 } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin", "principal"];

interface StudentRecord {
  id: string;
  studentNumber: string;
  fullName: string;
  classGroup: string;
  isActive: boolean;
  history: string[];
}

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [classNames, setClassNames] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [movingStudent, setMovingStudent] = useState<StudentRecord | null>(null);
  const [targetClass, setTargetClass] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNisn, setNewNisn] = useState("");
  const [newGender, setNewGender] = useState<"L" | "P">("L");
  const [newClass, setNewClass] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const loadStudents = () => {
    fetchAdminMasterData<{ students: StudentRecord[]; classNames: string[] }>("students").then((data) => {
      if (!data) return;
      setStudents(data.students);
      setClassNames(data.classNames);
      if (data.classNames.length > 0) {
        setTargetClass((prev) => prev || data.classNames[0]);
        setNewClass((prev) => prev || data.classNames[0]);
      }
    });
  };

  useEffect(() => {
    loadStudents();
  }, []);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const res = await postAdminMasterData({
      type: "student",
      fullName: newName,
      studentNumber: newNisn,
      gender: newGender,
      classGroup: newClass,
    });
    if (!res.ok) {
      setActionError(res.error || "Gagal menambah siswa.");
      return;
    }
    setNewName("");
    setNewNisn("");
    setShowAddModal(false);
    loadStudents();
  };

  const handleDeleteStudent = async (s: StudentRecord) => {
    if (!window.confirm(`Hapus data siswa "${s.fullName}"?`)) return;
    const res = await deleteAdminMasterData("student", s.id);
    if (!res.ok) {
      setActionError(res.error || "Gagal menghapus siswa.");
      return;
    }
    loadStudents();
  };

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.studentNumber.toLowerCase().includes(q) ||
      s.classGroup.toLowerCase().includes(q)
    );
  });

  const handleMoveClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingStudent) return;
    setStudents((prev) =>
      prev.map((s) =>
        s.id === movingStudent.id && s.classGroup !== targetClass
          ? {
              ...s,
              classGroup: targetClass,
              history: [
                `Pindah dari ${s.classGroup} ke ${targetClass}`,
                ...s.history,
              ],
            }
          : s
      )
    );
    setMovingStudent(null);
  };

  const toggleStatus = (id: string) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === id ? { ...s, isActive: !s.isActive } : s))
    );
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Users className="w-6 h-6 text-[var(--pk-primary)]" />
                Kelola Murid &amp; Keanggotaan Rombel
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Pantau status aktif murid, rombel saat ini, dan riwayat perpindahan kelas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowAddModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Siswa
            </button>
          </div>

          {actionError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {actionError}
            </div>
          )}

          <div className="bg-[var(--pk-surface)] rounded-2xl shadow-sm border border-[var(--pk-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--pk-border)]">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-[var(--pk-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari NIS, nama, atau rombel..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-medium text-[var(--pk-text)] focus:outline-none focus:border-[var(--pk-primary)]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                    <th className="p-4">NIS</th>
                    <th className="p-4">Nama Murid</th>
                    <th className="p-4">Rombel Aktif</th>
                    <th className="p-4">Riwayat Terbaru</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pk-border)] text-sm font-medium">
                  {filtered.map((s) => (
                    <tr key={s.id} className="hover:bg-[var(--pk-hover)] transition-colors">
                      <td className="p-4 font-bold text-[var(--pk-muted)]">{s.studentNumber}</td>
                      <td className="p-4 font-bold text-[var(--pk-text)]">{s.fullName}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                          {s.classGroup}
                        </span>
                      </td>
                      <td className="p-4 text-xs text-[var(--pk-muted)]">{s.history[0]}</td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => toggleStatus(s.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                            s.isActive
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-red-500/15 text-red-500"
                          }`}
                        >
                          {s.isActive ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>
                      <td className="p-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setMovingStudent(s);
                            setTargetClass(s.classGroup);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Pindah Rombel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStudent(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Hapus siswa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {showAddModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Tambah Siswa"
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl">
                <h3 className="text-lg font-bold text-[var(--pk-text)] mb-4">
                  Tambah Data Siswa
                </h3>
                <form onSubmit={handleAddStudent} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Nama lengkap siswa"
                      className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        NIS / NISN
                      </label>
                      <input
                        type="text"
                        value={newNisn}
                        onChange={(e) => setNewNisn(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Jenis Kelamin
                      </label>
                      <select
                        value={newGender}
                        onChange={(e) => setNewGender(e.target.value as "L" | "P")}
                        className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      >
                        <option value="L">Laki-laki</option>
                        <option value="P">Perempuan</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Kelas / Rombel
                    </label>
                    <select
                      value={newClass}
                      onChange={(e) => setNewClass(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    >
                      {classNames.map((cn) => (
                        <option key={cn} value={cn}>
                          {cn}
                        </option>
                      ))}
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
                      className="px-4 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan Siswa
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {movingStudent && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pindah Rombel Murid"
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl">
                <h3 className="text-lg font-bold text-[var(--pk-text)] mb-1">
                  Pindah Rombel Murid
                </h3>
                <p className="text-xs text-[var(--pk-muted)] mb-4">
                  {movingStudent.fullName} ({movingStudent.studentNumber})
                </p>
                <form onSubmit={handleMoveClass} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Rombel Tujuan
                    </label>
                    <select
                      value={targetClass}
                      onChange={(e) => setTargetClass(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    >
                      {classNames.map((cn) => (
                        <option key={cn} value={cn}>
                          {cn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setMovingStudent(null)}
                      className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan Perpindahan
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
