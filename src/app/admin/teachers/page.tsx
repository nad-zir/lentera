"use client";

import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  fetchAdminMasterData,
  postAdminMasterData,
  deleteAdminMasterData,
  parseCsvRecords,
  downloadCsvFile,
} from "@/lib/supabase/admin-fetch";
import { BookOpen, Plus, Trash2, Download, Upload, X } from "lucide-react";
import { ScrollSelect } from "@/components/ui/scroll-select";

const ADMIN_ROLES: UserRole[] = ["admin", "principal"];

interface TeacherRecord {
  id: string;
  employeeNumber: string;
  fullName: string;
  email: string;
  assignments: { id: string; subject: string; classGroup: string }[];
}

export default function AdminTeachersPage() {
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [subjectNames, setSubjectNames] = useState<string[]>([]);
  const [classNames, setClassNames] = useState<string[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [newSubject, setNewSubject] = useState("");
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTeacherName, setNewTeacherName] = useState("");
  const [newTeacherNip, setNewTeacherNip] = useState("");
  const [newTeacherRole, setNewTeacherRole] = useState<"teacher" | "principal">("teacher");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadTeachers = () => {
    fetchAdminMasterData<{
      teachers: TeacherRecord[];
      subjectNames: string[];
      classNames: string[];
    }>("teachers").then((data) => {
      if (!data) return;
      setTeachers(data.teachers);
      setSubjectNames(data.subjectNames);
      setClassNames(data.classNames);
      if (data.subjectNames.length > 0) setNewSubject((prev) => prev || data.subjectNames[0]);
    });
  };

  useEffect(() => {
    loadTeachers();
  }, []);

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const res = await postAdminMasterData({
      type: "teacher",
      fullName: newTeacherName,
      employeeNumber: newTeacherNip,
      role: newTeacherRole,
    });
    if (!res.ok) {
      setActionError(res.error || "Gagal menambah guru.");
      return;
    }
    setNewTeacherName("");
    setNewTeacherNip("");
    setShowAddModal(false);
    setActionNotice("Data guru berhasil ditambahkan.");
    loadTeachers();
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      "data-guru-pkbm.csv",
      ["NIP", "Nama Lengkap", "Email / Status"],
      teachers.map((t) => [t.employeeNumber, t.fullName, t.email])
    );
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setActionError(null);
    setActionNotice(null);

    const text = await file.text();
    const records = parseCsvRecords(text);
    const rows = records
      .filter((r) => (r["peran"] || "").toLowerCase() !== "admin")
      .map((r) => ({
        fullName: r["nama lengkap"] || r["nama"] || r["fullname"] || "",
        employeeNumber: r["nip"] || r["nuptk"] || r["employee_number"] || "",
        role: r["peran"] || r["role"] || "teacher",
        title: r["gelar"] || r["title"] || "",
      }));

    const res = await postAdminMasterData({ type: "import-teachers", rows });
    if (!res.ok) {
      setActionError(res.error || "Gagal mengimpor data guru.");
      return;
    }
    setActionNotice(
      `Impor selesai: ${res.imported ?? 0} guru berhasil ditambahkan${res.failed ? `, ${res.failed} dilewati` : ""}.`
    );
    loadTeachers();
  };

  const handleDeleteTeacher = async (t: TeacherRecord) => {
    if (!window.confirm(`Hapus data guru "${t.fullName}"?`)) return;
    const res = await deleteAdminMasterData("teacher", t.id);
    if (!res.ok) {
      setActionError(res.error || "Gagal menghapus guru.");
      return;
    }
    loadTeachers();
  };

  const toggleClassSelection = (clsName: string) => {
    setSelectedClasses((prev) =>
      prev.includes(clsName) ? prev.filter((c) => c !== clsName) : [...prev, clsName]
    );
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeacherId || !newSubject || selectedClasses.length === 0) {
      setActionError("Pilih mata pelajaran dan minimal satu kelas.");
      return;
    }
    setActionError(null);
    setActionNotice(null);

    const res = await postAdminMasterData({
      type: "assignment-batch",
      teacherId: selectedTeacherId,
      subject: newSubject,
      classGroups: selectedClasses,
    });
    if (!res.ok) {
      setActionError(res.error || "Gagal menyimpan penugasan guru.");
      setSelectedTeacherId(null);
      return;
    }

    const assignedCount = selectedClasses.length;
    setSelectedTeacherId(null);
    setSelectedClasses([]);
    setActionNotice(`Berhasil menugaskan ${newSubject} ke ${assignedCount} kelas.`);
    loadTeachers();
  };

  const removeAssignment = async (_teacherId: string, assignmentId: string) => {
    setActionError(null);
    const res = await deleteAdminMasterData("assignment", assignmentId);
    if (!res.ok) {
      setActionError(res.error || "Gagal menghapus penugasan.");
      return;
    }
    loadTeachers();
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <BookOpen className="w-6 h-6 text-[var(--pk-primary)]" />
                Kelola Guru &amp; Penugasan Mengajar
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Satu guru dapat ditugaskan ke beberapa mata pelajaran dan rombongan belajar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] font-bold text-xs hover:border-[var(--pk-primary)] cursor-pointer"
              >
                <Download className="w-4 h-4 text-[var(--pk-primary)]" />
                Ekspor CSV
              </button>
              <label className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] font-bold text-xs hover:border-[var(--pk-primary)] cursor-pointer">
                <Upload className="w-4 h-4 text-[var(--pk-primary)]" />
                Impor CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleImportCsv}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setShowAddModal(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Guru
              </button>
            </div>
          </div>

          {actionNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
              {actionNotice}
            </div>
          )}

          {actionError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {actionError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {teachers.map((t) => (
              <div
                key={t.id}
                className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold text-[var(--pk-primary)] uppercase tracking-wider">
                      {t.employeeNumber}
                    </span>
                    <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                      {t.fullName}
                    </h2>
                    <p className="text-xs text-[var(--pk-muted)]">{t.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClasses([]);
                        setSelectedTeacherId(t.id);
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tugaskan Mapel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTeacher(t)}
                      className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Hapus guru"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">
                    Penugasan Aktif ({t.assignments.length})
                  </p>
                  {t.assignments.length === 0 ? (
                    <p className="text-xs text-[var(--pk-muted)] italic">
                      Belum ada mapel yang diampu.
                    </p>
                  ) : (
                    Object.entries(
                      t.assignments.reduce<
                        Record<string, { id: string; classGroup: string }[]>
                      >((acc, a) => {
                        if (!acc[a.subject]) acc[a.subject] = [];
                        acc[a.subject].push({ id: a.id, classGroup: a.classGroup });
                        return acc;
                      }, {})
                    ).map(([subject, items]) => (
                      <div
                        key={subject}
                        className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[var(--pk-text)]">
                            {subject}
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--pk-muted)]">
                            {items.length} kelas
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {items.map((item) => (
                            <span
                              key={item.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--pk-surface)] border border-[var(--pk-border)] text-[11px] font-semibold text-[var(--pk-text)]"
                            >
                              {item.classGroup}
                              <button
                                type="button"
                                onClick={() => removeAssignment(t.id, item.id)}
                                className="text-[var(--pk-muted)] hover:text-red-500 cursor-pointer"
                                title={`Hapus ${subject} - ${item.classGroup}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>

          {showAddModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Tambah Guru"
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl">
                <h3 className="text-lg font-bold text-[var(--pk-text)] mb-4">
                  Tambah Data Guru
                </h3>
                <form onSubmit={handleAddTeacher} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Nama Lengkap &amp; Gelar
                    </label>
                    <input
                      type="text"
                      required
                      value={newTeacherName}
                      onChange={(e) => setNewTeacherName(e.target.value)}
                      placeholder="Contoh: Drs. Ahmad Fauzi, M.Pd."
                      className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        NIP / NUPTK
                      </label>
                      <input
                        type="text"
                        value={newTeacherNip}
                        onChange={(e) => setNewTeacherNip(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Peran
                      </label>
                      <select
                        value={newTeacherRole}
                        onChange={(e) => setNewTeacherRole(e.target.value as "teacher" | "principal")}
                        className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      >
                        <option value="teacher">Guru</option>
                        <option value="principal">Kepala Sekolah</option>
                      </select>
                    </div>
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
                      Simpan Guru
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {selectedTeacherId && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Tambah Penugasan Mengajar"
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl">
                <h3 className="text-lg font-bold text-[var(--pk-text)] mb-4">
                  Tambah Penugasan Mengajar
                </h3>
                <form onSubmit={handleAddAssignment} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Mata Pelajaran
                    </label>
                    <ScrollSelect
                      value={newSubject}
                      onChange={setNewSubject}
                      placeholder="Pilih Mata Pelajaran"
                      options={subjectNames.map((s) => ({ value: s, label: s }))}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase">
                        Pilih Kelas / Rombel ({selectedClasses.length} dipilih)
                      </label>
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setSelectedClasses([...classNames])}
                          className="text-[var(--pk-primary)] hover:underline cursor-pointer"
                        >
                          Pilih Semua
                        </button>
                        <span className="text-[var(--pk-muted)]">•</span>
                        <button
                          type="button"
                          onClick={() => setSelectedClasses([])}
                          className="text-[var(--pk-muted)] hover:underline cursor-pointer"
                        >
                          Bersihkan
                        </button>
                      </div>
                    </div>
                    <div className="max-h-52 overflow-y-auto rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] p-2.5 grid grid-cols-2 gap-2">
                      {classNames.length === 0 ? (
                        <p className="col-span-2 text-xs text-[var(--pk-muted)] p-2">
                          Belum ada kelas aktif.
                        </p>
                      ) : (
                        classNames.map((c) => {
                          const checked = selectedClasses.includes(c);
                          return (
                            <label
                              key={c}
                              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                checked
                                  ? "border-[var(--pk-primary)] bg-[var(--pk-primary)]/10 text-[var(--pk-primary)]"
                                  : "border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)] hover:border-[var(--pk-primary)]/50"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleClassSelection(c)}
                                className="accent-[var(--pk-primary)] rounded"
                              />
                              <span className="truncate">{c}</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTeacherId(null)}
                      className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan Penugasan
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
