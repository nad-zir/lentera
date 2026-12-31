"use client";

import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { fetchAdminMasterData } from "@/lib/supabase/admin-fetch";
import { Folder, Plus, Trash2, Users, Pencil, RefreshCw } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin", "principal"];

interface ClassGroup {
  id: string;
  name: string;
  level: string;
  homeroomTeacher: string;
  studentCount: number;
}

export default function AdminClassesPage() {
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadClasses = async (manualRefresh = false) => {
    if (manualRefresh) setIsRefreshing(true);
    try {
      const data = await fetchAdminMasterData<{ classes: ClassGroup[] }>("classes", manualRefresh);
      if (data?.classes) setClasses(data.classes);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadClasses(false);
  }, []);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [level, setLevel] = useState("Setara SMA");
  const [teacher, setTeacher] = useState("");
  const [studentCount, setStudentCount] = useState(0);

  const openCreateModal = () => {
    setEditingId(null);
    setName("");
    setLevel("Setara SMA");
    setTeacher("");
    setStudentCount(0);
    setShowModal(true);
  };

  const openEditModal = (c: ClassGroup) => {
    setEditingId(c.id);
    setName(c.name);
    setLevel(c.level);
    setTeacher(c.homeroomTeacher);
    setStudentCount(c.studentCount);
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !teacher.trim()) return;
    if (editingId) {
      setClasses(
        classes.map((c) =>
          c.id === editingId
            ? {
                ...c,
                name: name.trim(),
                level,
                homeroomTeacher: teacher.trim(),
                studentCount: Math.max(0, Number(studentCount) || 0),
              }
            : c
        )
      );
    } else {
      setClasses([
        ...classes,
        {
          id: Date.now().toString(),
          name: name.trim(),
          level,
          homeroomTeacher: teacher.trim(),
          studentCount: Math.max(0, Number(studentCount) || 0),
        },
      ]);
    }
    setEditingId(null);
    setName("");
    setTeacher("");
    setStudentCount(0);
    setShowModal(false);
  };

  const deleteClass = (id: string) => {
    setClasses(classes.filter(c => c.id !== id));
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div>
            <h1 className="text-2xl font-display font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Folder className="w-6 h-6 text-[var(--pk-primary)]" />
              Kelola Kelas & Rombel
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Atur tingkat kelas, rombongan belajar, dan penugasan wali kelas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadClasses(true)}
              disabled={isRefreshing}
              className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 text-slate-700 rounded-xl font-bold text-xs hover:border-[var(--pk-primary)] transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[var(--pk-primary)] ${isRefreshing ? "animate-spin" : ""}`} />
              {isRefreshing ? "Menyegarkan..." : "Muat Ulang"}
            </button>
            <button
              onClick={openCreateModal}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] text-white rounded-xl font-bold text-sm shadow-md hover:opacity-90 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Kelas
            </button>
          </div>
        </div>

        {/* Tabel Kelas */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Nama Rombel / Kelas</th>
                  <th className="p-4">Tingkat</th>
                  <th className="p-4">Wali Kelas</th>
                  <th className="p-4">Jumlah Siswa</th>
                  <th className="p-4 pr-6 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm font-medium text-slate-700">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-xs text-slate-500">
                      Memuat daftar kelas &amp; rombel dari database...
                    </td>
                  </tr>
                ) : classes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-xs text-slate-500">
                      Belum ada data kelas/rombel.
                    </td>
                  </tr>
                ) : (
                  classes.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-4 font-bold text-slate-900">{c.name}</td>
                    <td className="p-4">
                      <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold border border-emerald-200">
                        {c.level}
                      </span>
                    </td>
                    <td className="p-4">{c.homeroomTeacher}</td>
                    <td className="p-4">
                      <span className="inline-flex items-center gap-1.5 text-slate-600 font-bold">
                        <Users className="w-4 h-4 text-slate-400" />
                        {c.studentCount} Siswa
                      </span>
                    </td>
                    <td className="p-4 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="p-1.5 text-slate-400 hover:text-[var(--pk-primary)] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Rombel"
                          aria-label={`Edit ${c.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteClass(c.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Hapus"
                          aria-label={`Hapus ${c.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Tambah / Edit Kelas */}
        {showModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? "Edit Kelas / Rombel" : "Tambah Kelas / Rombel"}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
              <h3 className="text-xl font-bold text-slate-900 mb-4">
                {editingId ? "Edit Kelas / Rombel" : "Tambah Kelas / Rombel"}
              </h3>
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Nama Rombel</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Paket C - IPS 2"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Tingkat Pendidikan</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium bg-white"
                  >
                    <option value="Setara SD">Setara SD (Paket A)</option>
                    <option value="Setara SMP">Setara SMP (Paket B)</option>
                    <option value="Setara SMA">Setara SMA (Paket C)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Wali Kelas</label>
                  <input
                    type="text"
                    value={teacher}
                    onChange={(e) => setTeacher(e.target.value)}
                    placeholder="Nama lengkap beserta gelar"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Jumlah Siswa</label>
                  <input
                    type="number"
                    min={0}
                    value={studentCount}
                    onChange={(e) => setStudentCount(Number(e.target.value))}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                  />
                </div>
                <div className="flex items-center justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[var(--pk-primary)] text-white font-bold text-sm shadow-md hover:opacity-90 transition-all"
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
