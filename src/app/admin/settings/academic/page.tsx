"use client";

import { useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { Calendar, Plus, CheckCircle, Trash2 } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin", "principal"];

interface AcademicYear {
  id: string;
  name: string;
  semester: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export default function AcademicYearPage() {
  const [years, setYears] = useState<AcademicYear[]>([
    { id: "1", name: "2025/2026", semester: "Genap", startDate: "2026-01-05", endDate: "2026-06-20", isActive: true },
    { id: "2", name: "2025/2026", semester: "Ganjil", startDate: "2025-07-14", endDate: "2025-12-19", isActive: false },
    { id: "3", name: "2024/2025", semester: "Genap", startDate: "2025-01-06", endDate: "2025-06-20", isActive: false },
  ]);

  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSemester, setNewSemester] = useState("Ganjil");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newStart || !newEnd) return;
    const newItem: AcademicYear = {
      id: Date.now().toString(),
      name: newName,
      semester: newSemester,
      startDate: newStart,
      endDate: newEnd,
      isActive: false,
    };
    setYears([newItem, ...years]);
    setShowModal(false);
    setNewName("");
    setNewStart("");
    setNewEnd("");
  };

  const setActiveYear = (id: string) => {
    setYears(years.map(y => ({ ...y, isActive: y.id === id })));
  };

  const deleteYear = (id: string) => {
    setYears(years.filter(y => y.id !== id));
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div>
            <h1 className="text-2xl font-display font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Calendar className="w-6 h-6 text-[var(--pk-primary)]" />
              Tahun Ajaran & Semester
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Kelola periode tahun ajaran aktif dan semester pembelajaran PKBM.
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] text-white rounded-xl font-bold text-sm shadow-md hover:opacity-90 transition-all"
          >
            <Plus className="w-4 h-4" />
            Tambah Periode
          </button>
        </div>

        {/* Tabel Periode */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Tahun Ajaran</th>
                  <th className="p-4">Semester</th>
                  <th className="p-4">Tanggal Mulai</th>
                  <th className="p-4">Tanggal Selesai</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm font-medium text-slate-700">
                {years.map((y) => (
                  <tr key={y.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-4 font-bold text-slate-900">{y.name}</td>
                    <td className="p-4">{y.semester}</td>
                    <td className="p-4 text-slate-500">{y.startDate}</td>
                    <td className="p-4 text-slate-500">{y.endDate}</td>
                    <td className="p-4">
                      {y.isActive ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold border border-emerald-200">
                          <CheckCircle className="w-3.5 h-3.5" />
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-500 rounded-full text-xs font-semibold">
                          Tidak Aktif
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-right space-x-2">
                      {!y.isActive && (
                        <button
                          onClick={() => setActiveYear(y.id)}
                          className="px-3 py-1.5 bg-emerald-50 text-[var(--pk-primary)] hover:bg-emerald-100 rounded-lg text-xs font-bold transition-all"
                        >
                          Aktifkan
                        </button>
                      )}
                      <button
                        onClick={() => deleteYear(y.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Hapus"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Tambah */}
        {showModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tambah Tahun Ajaran Baru"
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
              <h3 className="text-xl font-bold text-slate-900 mb-4">Tambah Tahun Ajaran Baru</h3>
              <form onSubmit={handleAdd} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Nama Tahun Ajaran</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Contoh: 2026/2027"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Semester</label>
                  <select
                    value={newSemester}
                    onChange={(e) => setNewSemester(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium bg-white"
                  >
                    <option value="Ganjil">Ganjil</option>
                    <option value="Genap">Genap</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Mulai</label>
                    <input
                      type="date"
                      value={newStart}
                      onChange={(e) => setNewStart(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Selesai</label>
                    <input
                      type="date"
                      value={newEnd}
                      onChange={(e) => setNewEnd(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium"
                      required
                    />
                  </div>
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
