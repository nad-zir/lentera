"use client";

import { useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { BookOpen, Plus, Trash2, CheckCircle, Pencil } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin", "principal"];

interface Subject {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

export default function AdminSubjectsPage() {
  const [subjects, setSubjects] = useState<Subject[]>([
    { id: "1", code: "MTK", name: "Matematika", description: "Mata pelajaran dasar untuk semua paket dan jenjang.", isActive: true },
    { id: "2", code: "IND", name: "Bahasa Indonesia", description: "Mata pelajaran kebahasaan dan keterampilan berbahasa.", isActive: true },
    { id: "3", code: "IPA", name: "Ilmu Pengetahuan Alam", description: "Mempelajari fenomena alam dan dasar-dasar sains.", isActive: true },
    { id: "4", code: "IPS", name: "Ilmu Pengetahuan Sosial", description: "Mempelajari masyarakat, sejarah, dan geografi.", isActive: true },
    { id: "5", code: "PPKn", name: "Pendidikan Pancasila", description: "Membentuk karakter dan nilai kebangsaan.", isActive: true },
    { id: "6", code: "BAING", name: "Bahasa Inggris", description: "Mata pelajaran bahasa asing dan komunikasi global.", isActive: true },
    { id: "7", code: "KIPAK", name: "Kewirausahaan & PKP", description: "Keterampilan hidup, kepramukaan, dan usaha mandiri.", isActive: false },
  ]);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingId(null);
    setNewCode("");
    setNewName("");
    setNewDesc("");
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (s: Subject) => {
    setEditingId(s.id);
    setNewCode(s.code);
    setNewName(s.name);
    setNewDesc(s.description);
    setFormError(null);
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const normalizedCode = newCode.trim().toUpperCase();
    const normalizedName = newName.trim();
    if (!normalizedCode || !normalizedName) return;
    if (
      subjects.some(
        (s) => s.id !== editingId && s.code.toUpperCase() === normalizedCode
      )
    ) {
      setFormError("Kode mata pelajaran sudah terdaftar.");
      return;
    }

    if (editingId) {
      setSubjects(
        subjects.map((s) =>
          s.id === editingId
            ? {
                ...s,
                code: normalizedCode,
                name: normalizedName,
                description: newDesc.trim(),
              }
            : s
        )
      );
    } else {
      setSubjects([
        ...subjects,
        {
          id: Date.now().toString(),
          code: normalizedCode,
          name: normalizedName,
          description: newDesc.trim(),
          isActive: true,
        },
      ]);
    }
    setEditingId(null);
    setNewCode("");
    setNewName("");
    setNewDesc("");
    setShowModal(false);
  };

  const deleteSubject = (id: string) => {
    setSubjects(subjects.filter(s => s.id !== id));
  };

  const toggleActive = (id: string) => {
    setSubjects(subjects.map(s => s.id === id ? { ...s, isActive: !s.isActive } : s));
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div>
            <h1 className="text-2xl font-display font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <BookOpen className="w-6 h-6 text-[var(--pk-primary)]" />
              Kelola Mata Pelajaran
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Kelola katalog mapel dan penugasan guru untuk masing-masing rombel.
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] text-white rounded-xl font-bold text-sm shadow-md hover:opacity-90 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Mapel
          </button>
        </div>

        {/* Tabel Mata Pelajaran */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Kode</th>
                  <th className="p-4">Nama Mata Pelajaran</th>
                  <th className="p-4">Deskripsi</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm font-medium text-slate-700">
                {subjects.map((s) => (
                  <tr key={s.id} className={`hover:bg-slate-50/80 transition-colors ${!s.isActive ? 'opacity-50' : ''}`}>
                    <td className="p-4">
                      <span className="px-2 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-bold border border-slate-200">
                        {s.code}
                      </span>
                    </td>
                    <td className="p-4 font-bold text-slate-900">{s.name}</td>
                    <td className="p-4 text-slate-500 max-w-xs truncate">{s.description || '-'}</td>
                    <td className="p-4">
                      <button
                        onClick={() => toggleActive(s.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                          s.isActive 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {s.isActive ? <CheckCircle className="w-3.5 h-3.5" /> : <span className="w-3.5 h-3.5"></span>}
                        {s.isActive ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="p-4 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="p-1.5 text-slate-400 hover:text-[var(--pk-primary)] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Mapel"
                          aria-label={`Edit ${s.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSubject(s.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Hapus"
                          aria-label={`Hapus ${s.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Tambah / Edit */}
        {showModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? "Edit Mata Pelajaran" : "Tambah Mata Pelajaran"}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
              <h3 className="text-xl font-bold text-slate-900 mb-4">
                {editingId ? "Edit Mata Pelajaran" : "Tambah Mata Pelajaran"}
              </h3>
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Kode Mapel</label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="Contoh: MTK"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-bold uppercase"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Nama Mapel</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Contoh: Matematika"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Deskripsi (Opsional)</label>
                  <textarea
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    rows={2}
                    placeholder="Ringkasan materi atau tujuan mapel"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium resize-none"
                  />
                </div>
                {formError && (
                  <p className="text-xs font-semibold text-red-600 bg-red-50 rounded-lg px-3 py-2">
                    {formError}
                  </p>
                )}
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
