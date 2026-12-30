"use client";

import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { fetchTeacherAssignments } from "@/lib/supabase/teacher-portal";
import {
  validateChapterPayload,
  type ChapterStatus,
} from "@/lib/validation/chapters";
import {
  BookOpen,
  Plus,
  ArrowUp,
  ArrowDown,
  Archive,
  CheckCircle2,
  FileEdit,
  AlertCircle,
  Trash2,
  Layers,
} from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];

interface LearningObjective {
  id: string;
  description: string;
  sequence: number;
}

interface ChapterItem {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  description: string;
  sequence: number;
  status: ChapterStatus;
  objectives: LearningObjective[];
}

const ASSIGNED_SUBJECTS = [
  { id: "sub-mtk", name: "Matematika (Paket C)" },
  { id: "sub-ind", name: "Bahasa Indonesia (Paket B)" },
];

const INITIAL_CHAPTERS: ChapterItem[] = [
  {
    id: "ch-1",
    subjectId: "sub-mtk",
    subjectName: "Matematika (Paket C)",
    title: "BAB 1: Persamaan & Pertidaksamaan Linear",
    description: "Konsep dasar persamaan linear satu variabel dan penerapannya.",
    sequence: 1,
    status: "published",
    objectives: [
      { id: "tp-1", sequence: 1, description: "Menentukan himpunan penyelesaian persamaan linear satu variabel." },
      { id: "tp-2", sequence: 2, description: "Menyelesaikan masalah kontekstual menggunakan pertidaksamaan linear." },
    ],
  },
  {
    id: "ch-2",
    subjectId: "sub-mtk",
    subjectName: "Matematika (Paket C)",
    title: "BAB 2: Turunan Fungsi Aljabar",
    description: "Pengenalan limit dan aturan turunan fungsi aljabar.",
    sequence: 2,
    status: "draft",
    objectives: [
      { id: "tp-3", sequence: 1, description: "Memahami definisi turunan fungsi sebagai laju perubahan." },
      { id: "tp-4", sequence: 2, description: "Menentukan turunan pertama fungsi aljabar sederhana." },
      { id: "tp-5", sequence: 3, description: "Menentukan titik stasioner fungsi aljabar." },
    ],
  },
  {
    id: "ch-3",
    subjectId: "sub-ind",
    subjectName: "Bahasa Indonesia (Paket B)",
    title: "BAB 1: Struktur Teks Eksposisi",
    description: "Mengidentifikasi tesis, argumentasi, dan penegasan ulang.",
    sequence: 1,
    status: "published",
    objectives: [
      { id: "tp-6", sequence: 1, description: "Mengidentifikasi struktur dan kaidah kebahasaan teks eksposisi." },
    ],
  },
];

export default function TeacherChaptersPage() {
  const [assignedSubjects, setAssignedSubjects] = useState<{ id: string; name: string }[]>(ASSIGNED_SUBJECTS);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(ASSIGNED_SUBJECTS[0].id);

  useEffect(() => {
    fetchTeacherAssignments().then((rows) => {
      if (rows.length === 0) return;
      const uniqueSubjects = Array.from(new Set(rows.map((r) => r.subject))).map((name) => ({
        id: name,
        name,
      }));
      setAssignedSubjects(uniqueSubjects);
      setSelectedSubjectId(uniqueSubjects[0].id);
    });
  }, []);
  const [chapters, setChapters] = useState<ChapterItem[]>(INITIAL_CHAPTERS);
  const [showArchived, setShowArchived] = useState(false);

  // Modal form state (Create / Edit)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formStatus, setFormStatus] = useState<ChapterStatus>("draft");
  const [formObjectives, setFormObjectives] = useState<string[]>([""]);
  const [formError, setFormError] = useState<string | null>(null);

  const visibleChapters = chapters
    .filter(
      (c) =>
        c.subjectId === selectedSubjectId &&
        (showArchived ? true : c.status !== "archived")
    )
    .sort((a, b) => a.sequence - b.sequence);

  const openCreateModal = () => {
    setEditingChapterId(null);
    setFormTitle("");
    setFormDescription("");
    setFormStatus("draft");
    setFormObjectives([""]);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (chapter: ChapterItem) => {
    setEditingChapterId(chapter.id);
    setFormTitle(chapter.title);
    setFormDescription(chapter.description);
    setFormStatus(chapter.status);
    setFormObjectives(
      chapter.objectives.length > 0
        ? [...chapter.objectives]
            .sort((a, b) => a.sequence - b.sequence)
            .map((o) => o.description)
        : [""]
    );
    setFormError(null);
    setIsModalOpen(true);
  };

  const addObjectiveField = () => {
    if (formObjectives.length >= 3) return;
    setFormObjectives((prev) => [...prev, ""]);
  };

  const removeObjectiveField = (index: number) => {
    if (formObjectives.length <= 1) return;
    setFormObjectives((prev) => prev.filter((_, idx) => idx !== index));
  };

  const moveObjectiveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= formObjectives.length) return;
    setFormObjectives((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleSaveChapter = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateChapterPayload({
      subjectId: selectedSubjectId,
      title: formTitle,
      description: formDescription,
      status: formStatus,
      objectives: formObjectives.map((desc) => ({ description: desc })),
    });

    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    const subjectName =
      assignedSubjects.find((s) => s.id === selectedSubjectId)?.name || "";

    if (editingChapterId) {
      setChapters((prev) =>
        prev.map((c) =>
          c.id === editingChapterId
            ? {
                ...c,
                title: validation.data.title,
                description: validation.data.description,
                status: validation.data.status,
                objectives: validation.data.objectives.map((o, idx) => ({
                  id: `tp-${Date.now()}-${idx}`,
                  description: o.description,
                  sequence: o.sequence,
                })),
              }
            : c
        )
      );
    } else {
      const maxSeq = chapters
        .filter((c) => c.subjectId === selectedSubjectId)
        .reduce((acc, c) => Math.max(acc, c.sequence), 0);

      const created: ChapterItem = {
        id: `ch-${Date.now()}`,
        subjectId: selectedSubjectId,
        subjectName,
        title: validation.data.title,
        description: validation.data.description,
        sequence: maxSeq + 1,
        status: validation.data.status,
        objectives: validation.data.objectives.map((o, idx) => ({
          id: `tp-${Date.now()}-${idx}`,
          description: o.description,
          sequence: o.sequence,
        })),
      };
      setChapters((prev) => [...prev, created]);
    }

    setIsModalOpen(false);
  };

  const moveChapterSequence = (chapterId: string, direction: -1 | 1) => {
    const idx = visibleChapters.findIndex((c) => c.id === chapterId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= visibleChapters.length) return;

    const current = visibleChapters[idx];
    const swapTarget = visibleChapters[targetIdx];

    setChapters((prev) =>
      prev.map((c) => {
        if (c.id === current.id) return { ...c, sequence: swapTarget.sequence };
        if (c.id === swapTarget.id) return { ...c, sequence: current.sequence };
        return c;
      })
    );
  };

  const archiveChapter = (chapterId: string) => {
    setChapters((prev) =>
      prev.map((c) => (c.id === chapterId ? { ...c, status: "archived" } : c))
    );
  };

  const togglePublish = (chapterId: string) => {
    setChapters((prev) =>
      prev.map((c) =>
        c.id === chapterId
          ? { ...c, status: c.status === "published" ? "draft" : "published" }
          : c
      )
    );
  };

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
      <Layout>
        <div className="space-y-6">
          {/* Header */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Layers className="w-6 h-6 text-[var(--pk-primary)]" />
                BAB &amp; Tujuan Pembelajaran (TP)
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Susun struktur BAB untuk mata pelajaran yang Anda ampu. Setiap BAB wajib memiliki 1–3 TP.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah BAB Baru
            </button>
          </div>

          {/* Subject Filter & Archive Toggle */}
          <div className="bg-[var(--pk-surface)] p-4 rounded-2xl border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {assignedSubjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    selectedSubjectId === sub.id
                      ? "bg-[var(--pk-primary)] text-white shadow-sm"
                      : "bg-[var(--pk-background)] text-[var(--pk-muted)] hover:text-[var(--pk-text)] border border-[var(--pk-border)]"
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--pk-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-[var(--pk-border)] text-[var(--pk-primary)]"
              />
              <span>Tampilkan BAB diarsipkan</span>
            </label>
          </div>

          {/* Chapters List */}
          {visibleChapters.length === 0 ? (
            <div className="bg-[var(--pk-surface)] p-12 rounded-2xl border border-[var(--pk-border)] text-center space-y-3">
              <BookOpen className="w-10 h-10 text-[var(--pk-muted)] mx-auto opacity-60" />
              <h2 className="text-base font-bold text-[var(--pk-text)]">
                Belum ada BAB pada mata pelajaran ini
              </h2>
              <p className="text-xs text-[var(--pk-muted)] max-w-md mx-auto">
                Tambahkan BAB pertama beserta 1–3 Tujuan Pembelajaran (TP) sebagai acuan materi ajar dan asesmen.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleChapters.map((chapter, idx) => (
                <div
                  key={chapter.id}
                  className={`bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4 ${
                    chapter.status === "archived" ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-primary)]">
                          Urutan #{chapter.sequence}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            chapter.status === "published"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : chapter.status === "archived"
                              ? "bg-slate-500/15 text-[var(--pk-muted)]"
                              : "bg-amber-500/15 text-amber-600"
                          }`}
                        >
                          {chapter.status === "published"
                            ? "Diterbitkan"
                            : chapter.status === "archived"
                            ? "Diarsipkan"
                            : "Draft"}
                        </span>
                      </div>
                      <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                        {chapter.title}
                      </h2>
                      {chapter.description && (
                        <p className="text-xs text-[var(--pk-muted)]">{chapter.description}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveChapterSequence(chapter.id, -1)}
                        disabled={idx === 0}
                        title="Naikkan urutan BAB"
                        aria-label="Naikkan urutan BAB"
                        className="p-2 rounded-lg border border-[var(--pk-border)] text-[var(--pk-muted)] hover:text-[var(--pk-text)] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveChapterSequence(chapter.id, 1)}
                        disabled={idx === visibleChapters.length - 1}
                        title="Turunkan urutan BAB"
                        aria-label="Turunkan urutan BAB"
                        className="p-2 rounded-lg border border-[var(--pk-border)] text-[var(--pk-muted)] hover:text-[var(--pk-text)] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      {chapter.status !== "archived" && (
                        <button
                          type="button"
                          onClick={() => togglePublish(chapter.id)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-primary)] hover:bg-[var(--pk-hover)] cursor-pointer flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {chapter.status === "published" ? "Jadikan Draft" : "Terbitkan"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(chapter)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:bg-[var(--pk-hover)] cursor-pointer flex items-center gap-1"
                      >
                        <FileEdit className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      {chapter.status !== "archived" && (
                        <button
                          type="button"
                          onClick={() => archiveChapter(chapter.id)}
                          title="Arsipkan BAB (menjaga integritas materi/tugas)"
                          className="px-3 py-1.5 rounded-lg border border-[var(--pk-border)] text-xs font-bold text-amber-600 hover:bg-amber-500/10 cursor-pointer flex items-center gap-1"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          Arsipkan
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Learning Objectives (1-3 TP) */}
                  <div className="pt-3 border-t border-[var(--pk-border)] space-y-2">
                    <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                      Tujuan Pembelajaran ({chapter.objectives.length} / 3 TP)
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {[...chapter.objectives]
                        .sort((a, b) => a.sequence - b.sequence)
                        .map((tp) => (
                          <div
                            key={tp.id}
                            className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] text-xs flex items-start gap-2.5"
                          >
                            <span className="px-2 py-0.5 rounded-md bg-[var(--pk-primary)] text-white font-bold text-[10px] shrink-0">
                              TP {tp.sequence}
                            </span>
                            <span className="text-[var(--pk-text)] font-medium leading-relaxed">
                              {tp.description}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Create / Edit Modal */}
          {isModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingChapterId ? "Edit BAB & Tujuan Pembelajaran" : "Tambah BAB & TP Baru"}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
                <h3 className="text-xl font-bold text-[var(--pk-text)] mb-4">
                  {editingChapterId ? "Edit BAB & Tujuan Pembelajaran" : "Tambah BAB & TP Baru"}
                </h3>

                <form onSubmit={handleSaveChapter} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Judul BAB
                    </label>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="Contoh: BAB 3: Trigonometri Dasar"
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Ringkasan BAB (Opsional)
                    </label>
                    <textarea
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      rows={2}
                      placeholder="Gambaran singkat cakupan materi BAB ini"
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Status
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as ChapterStatus)}
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Diterbitkan</option>
                      <option value="archived">Diarsipkan</option>
                    </select>
                  </div>

                  {/* Dynamic 1-3 TP */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[var(--pk-muted)] uppercase">
                        Tujuan Pembelajaran (1–3 TP)
                      </label>
                      <button
                        type="button"
                        onClick={addObjectiveField}
                        disabled={formObjectives.length >= 3}
                        className="text-xs font-bold text-[var(--pk-primary)] disabled:opacity-40 cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah TP ({formObjectives.length}/3)
                      </button>
                    </div>

                    {formObjectives.map((desc, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <span className="px-2 py-2.5 rounded-lg bg-[var(--pk-background)] border border-[var(--pk-border)] text-[11px] font-bold text-[var(--pk-primary)] shrink-0">
                          TP {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={desc}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormObjectives((prev) =>
                              prev.map((item, i) => (i === idx ? val : item))
                            );
                          }}
                          placeholder={`Rumusan Tujuan Pembelajaran #${idx + 1}`}
                          className="flex-1 px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                          required
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveObjectiveField(idx, -1)}
                            disabled={idx === 0}
                            className="p-2 rounded-lg border border-[var(--pk-border)] text-[var(--pk-muted)] disabled:opacity-30 cursor-pointer"
                            title="Naikkan TP"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveObjectiveField(idx, 1)}
                            disabled={idx === formObjectives.length - 1}
                            className="p-2 rounded-lg border border-[var(--pk-border)] text-[var(--pk-muted)] disabled:opacity-30 cursor-pointer"
                            title="Turunkan TP"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeObjectiveField(idx)}
                            disabled={formObjectives.length <= 1}
                            className="p-2 rounded-lg border border-[var(--pk-border)] text-red-500 disabled:opacity-30 cursor-pointer"
                            title="Hapus TP"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {formError && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-semibold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan BAB &amp; TP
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
