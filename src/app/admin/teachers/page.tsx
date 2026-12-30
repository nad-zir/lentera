"use client";

import { useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { BookOpen, Plus, Trash2 } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin", "principal"];

interface TeacherRecord {
  id: string;
  employeeNumber: string;
  fullName: string;
  email: string;
  assignments: { id: string; subject: string; classGroup: string }[];
}

const INITIAL_TEACHERS: TeacherRecord[] = [
  {
    id: "t1",
    employeeNumber: "G-202601",
    fullName: "Drs. H. Ahmad Fauzi",
    email: "guru@sekolah",
    assignments: [
      { id: "a1", subject: "Matematika", classGroup: "Paket C - IPA 1" },
      { id: "a2", subject: "Matematika", classGroup: "Paket C - IPS 1" },
    ],
  },
  {
    id: "t2",
    employeeNumber: "G-202602",
    fullName: "Siti Aminah, M.Pd.",
    email: "siti.aminah@sekolah.id",
    assignments: [
      { id: "a3", subject: "Bahasa Indonesia", classGroup: "Paket B - Kelas 9" },
    ],
  },
];

export default function AdminTeachersPage() {
  const [teachers, setTeachers] = useState<TeacherRecord[]>(INITIAL_TEACHERS);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [newSubject, setNewSubject] = useState("Matematika");
  const [newClassGroup, setNewClassGroup] = useState("Paket C - IPS 1");

  const handleAddAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeacherId) return;
    setTeachers((prev) =>
      prev.map((t) => {
        if (t.id !== selectedTeacherId) return t;
        const exists = t.assignments.some(
          (a) => a.subject === newSubject && a.classGroup === newClassGroup
        );
        if (exists) return t;
        return {
          ...t,
          assignments: [
            ...t.assignments,
            { id: Date.now().toString(), subject: newSubject, classGroup: newClassGroup },
          ],
        };
      })
    );
    setSelectedTeacherId(null);
  };

  const removeAssignment = (teacherId: string, assignmentId: string) => {
    setTeachers((prev) =>
      prev.map((t) =>
        t.id === teacherId
          ? { ...t, assignments: t.assignments.filter((a) => a.id !== assignmentId) }
          : t
      )
    );
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)]">
            <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
              <BookOpen className="w-6 h-6 text-[var(--pk-primary)]" />
              Kelola Guru &amp; Penugasan Mengajar
            </h1>
            <p className="text-sm text-[var(--pk-muted)] mt-1">
              Satu guru dapat ditugaskan ke beberapa mata pelajaran dan rombongan belajar.
            </p>
          </div>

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
                  <button
                    type="button"
                    onClick={() => setSelectedTeacherId(t.id)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tugaskan Mapel
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">
                    Penugasan Aktif ({t.assignments.length})
                  </p>
                  {t.assignments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] text-xs"
                    >
                      <div>
                        <span className="font-bold text-[var(--pk-text)]">{a.subject}</span>
                        <span className="text-[var(--pk-muted)]"> • {a.classGroup}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAssignment(t.id, a.id)}
                        className="p-1 text-[var(--pk-muted)] hover:text-red-500 cursor-pointer"
                        title="Hapus penugasan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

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
                    <select
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    >
                      <option value="Matematika">Matematika</option>
                      <option value="Bahasa Indonesia">Bahasa Indonesia</option>
                      <option value="Bahasa Inggris">Bahasa Inggris</option>
                      <option value="Ilmu Pengetahuan Alam">Ilmu Pengetahuan Alam</option>
                      <option value="Ilmu Pengetahuan Sosial">Ilmu Pengetahuan Sosial</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Kelas / Rombel
                    </label>
                    <select
                      value={newClassGroup}
                      onChange={(e) => setNewClassGroup(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    >
                      <option value="Paket C - IPS 1">Paket C - IPS 1</option>
                      <option value="Paket C - IPA 1">Paket C - IPA 1</option>
                      <option value="Paket B - Kelas 9">Paket B - Kelas 9</option>
                      <option value="Paket A - Tingkat 4">Paket A - Tingkat 4</option>
                    </select>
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
