"use client";

import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchWithMemoryCache, invalidateMemoryCache } from "@/lib/supabase/client-cache";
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
  RefreshCw,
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

export default function TeacherChaptersPage() {
  const [assignedSubjects, setAssignedSubjects] = useState<{ id: string; name: string }[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const getAuthToken = async (): Promise<string | null> => {
    const client = getSupabaseBrowserClient();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    if (data.session?.access_token) return data.session.access_token;
    await new Promise((r) => setTimeout(r, 300));
    const retry = await client.auth.getSession();
    return retry.data.session?.access_token ?? null;
  };

  const loadChapters = async (subjectsList?: { id: string; name: string }[], manualRefresh = false) => {
    if (manualRefresh) setIsRefreshing(true);
    invalidateMemoryCache("chapters:list");
    try {
      const token = await getAuthToken();
      if (!token) return;

      const res = await fetch("/api/teacher/chapters", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;

      const json = (await res.json()) as {
        chapters?: Array<{
          id: string;
          subject_id: string;
          title: string;
          description?: string | null;
          sequence: number;
          status: ChapterStatus;
          learning_objectives?: Array<{ id: string; description: string; sequence: number }>;
        }>;
      };

      const refSubjects = subjectsList ?? assignedSubjects;
      const mapped: ChapterItem[] = (json.chapters ?? []).map((ch) => ({
        id: ch.id,
        subjectId: ch.subject_id,
        subjectName: refSubjects.find((s) => s.id === ch.subject_id)?.name || "Mata Pelajaran",
        title: ch.title,
        description: ch.description || "",
        sequence: ch.sequence,
        status: ch.status,
        objectives: (ch.learning_objectives ?? []).sort((a, b) => a.sequence - b.sequence),
      }));
      setChapters(mapped);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const loadAllData = async (manualRefresh = false) => {
    if (manualRefresh) setIsRefreshing(true);
    try {
      const token = await getAuthToken();
      if (!token) return;

      const [rows, json] = await Promise.all([
        fetchTeacherAssignments(),
        fetchWithMemoryCache<{
          chapters?: Array<{
            id: string;
            subject_id: string;
            title: string;
            description?: string | null;
            sequence: number;
            status: ChapterStatus;
            learning_objectives?: Array<{ id: string; description: string; sequence: number }>;
          }>;
        }>(
          "chapters:list",
          async () => {
            const res = await fetch("/api/teacher/chapters", {
              cache: "no-store",
              headers: { Authorization: `Bearer ${token}` },
            });
            return res.ok ? await res.json() : null;
          },
          { force: manualRefresh }
        ),
      ]);

      const subjMap = new Map<string, string>();
      for (const r of rows) {
        if (r.subjectId && r.subject) {
          subjMap.set(r.subjectId, r.subject);
        }
      }
      const uniqueSubjects = Array.from(subjMap.entries()).map(([id, name]) => ({ id, name }));
      setAssignedSubjects(uniqueSubjects);
      if (uniqueSubjects.length > 0) {
        setSelectedSubjectId((prev) =>
          uniqueSubjects.some((s) => s.id === prev) ? prev : uniqueSubjects[0].id
        );
      }

      if (json) {
        const mapped: ChapterItem[] = (json.chapters ?? []).map((ch) => ({
          id: ch.id,
          subjectId: ch.subject_id,
          subjectName: uniqueSubjects.find((s) => s.id === ch.subject_id)?.name || "Mata Pelajaran",
          title: ch.title,
          description: ch.description || "",
          sequence: ch.sequence,
          status: ch.status,
          objectives: (ch.learning_objectives ?? []).sort((a, b) => a.sequence - b.sequence),
        }));
        setChapters(mapped);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadAllData(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        loadAllData(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedSubjectId) {
      setFormError("Belum ada mata pelajaran yang ditugaskan ke akun Anda.");
      return;
    }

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

    const client = getSupabaseBrowserClient();
    const sessionRes = client ? await client.auth.getSession() : null;
    const token = sessionRes?.data.session?.access_token;
    if (!token) {
      setFormError("Sesi autentikasi tidak ditemukan.");
      return;
    }

    const res = await fetch("/api/teacher/chapters", {
      method: editingChapterId ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        id: editingChapterId || undefined,
        subjectId: selectedSubjectId,
        title: validation.data.title,
        description: validation.data.description,
        status: validation.data.status,
        objectives: validation.data.objectives.map((o) => ({ description: o.description })),
      }),
    });

    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFormError(json.error || "Gagal menyimpan BAB.");
      return;
    }

    setIsModalOpen(false);
    await loadChapters();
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

  const archiveChapter = async (chapterId: string) => {
    const client = getSupabaseBrowserClient();
    const sessionRes = client ? await client.auth.getSession() : null;
    const token = sessionRes?.data.session?.access_token;
    if (!token) return;
    await fetch("/api/teacher/chapters", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: chapterId, status: "archived" }),
    });
    await loadChapters();
  };

  const togglePublish = async (chapterId: string) => {
    const target = chapters.find((c) => c.id === chapterId);
    if (!target) return;
    const nextStatus = target.status === "published" ? "draft" : "published";
    const client = getSupabaseBrowserClient();
    const sessionRes = client ? await client.auth.getSession() : null;
    const token = sessionRes?.data.session?.access_token;
    if (!token) return;
    await fetch("/api/teacher/chapters", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: chapterId, status: nextStatus }),
    });
    await loadChapters();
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
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => loadAllData(true)}
                disabled={isRefreshing}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] text-[var(--pk-text)] rounded-xl font-bold text-xs transition-all cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[var(--pk-primary)] ${isRefreshing ? "animate-spin" : ""}`} />
                {isRefreshing ? "Menyegarkan..." : "Muat Ulang"}
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah BAB Baru
              </button>
            </div>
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
          {isLoading ? (
            <div className="bg-[var(--pk-surface)] p-12 rounded-2xl border border-[var(--pk-border)] text-center text-sm text-[var(--pk-muted)]">
              Memuat daftar BAB &amp; Tujuan Pembelajaran...
            </div>
          ) : visibleChapters.length === 0 ? (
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
