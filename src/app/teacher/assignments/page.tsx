"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchTeacherAssignments, type TeacherAssignedClass } from "@/lib/supabase/teacher-portal";
import { ScrollSelect } from "@/components/ui/scroll-select";
import {
  ASSESSMENT_TYPE_LABELS,
  QUESTION_TYPE_LABELS,
  distributeQuestionScores,
  validateAssessmentPayload,
  type AssessmentQuestionInput,
  type AssessmentStatus,
  type AssessmentType,
  type QuestionType,
} from "@/lib/validation/assessments";
import {
  CHAPTER_OPTIONS,
  CLASS_GROUPS,
} from "@/lib/storage/materials-store";
import {
  loadSharedAssessments,
  saveSharedAssessments,
  loadAssessmentAttempts,
  saveAssessmentAttempts,
  type AssessmentRecord,
  type AssessmentAttemptRecord,
} from "@/lib/storage/assessments-store";
import {
  FileText,
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Shuffle,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  AlertCircle,
  X,
  Users,
  Award,
  Image as ImageIcon,
} from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];
const SUBJECT_OPTIONS = ["Matematika", "Bahasa Indonesia", "Ilmu Pengetahuan Sosial"];

function createEmptyQuestion(
  sequence: number,
  questionType: QuestionType = "multiple_choice"
): AssessmentQuestionInput {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sequence,
    questionType,
    prompt: "",
    options: questionType === "multiple_choice" ? ["", "", "", ""] : [],
    answerKey: "",
    rubric: "",
    maxScore: 25,
  };
}

export default function TeacherAssignmentsPage() {
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttemptRecord[]>([]);
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [assignedClasses, setAssignedClasses] = useState<TeacherAssignedClass[]>([]);
  const [reviewAssessmentId, setReviewAssessmentId] = useState<string | null>(null);

  // Builder form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assessmentType, setAssessmentType] = useState<AssessmentType>("daily");
  const [classGroup, setClassGroup] = useState(CLASS_GROUPS[0] || "");
  const [subject, setSubject] = useState(SUBJECT_OPTIONS[0] || "");
  const [chapterTitle, setChapterTitle] = useState(CHAPTER_OPTIONS[0]?.title || "");
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [dueAt, setDueAt] = useState("2027-01-15T23:59");
  const [status, setStatus] = useState<AssessmentStatus>("published");
  const [questions, setQuestions] = useState<AssessmentQuestionInput[]>([
    createEmptyQuestion(1, "multiple_choice"),
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  // Manual grading state per attempt
  const [manualScores, setManualScores] = useState<Record<string, string>>({});
  const [manualFeedbacks, setManualFeedbacks] = useState<Record<string, string>>({});

  const loadServerAssessments = async () => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    let { data } = await client.auth.getSession();
    let token = data.session?.access_token;
    if (!token) {
      await new Promise((r) => setTimeout(r, 300));
      const retry = await client.auth.getSession();
      token = retry.data.session?.access_token;
    }
    if (!token) return;
    const res = await fetch("/api/assessments", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const json = (await res.json()) as { assessments?: AssessmentRecord[] };
    if (Array.isArray(json.assessments)) {
      setAssessments(json.assessments);
      saveSharedAssessments(json.assessments);
    }
  };

  useEffect(() => {
    setAttempts(loadAssessmentAttempts());
    loadServerAssessments();
    fetchTeacherAssignments().then((rows) => {
      setAssignedClasses(rows);
      if (rows.length > 0) {
        setClassGroup(rows[0].classGroup);
        setSubject(rows[0].subject);
      }
    });
  }, []);

  const teacherClassGroups = Array.from(new Set(assignedClasses.map((c) => c.classGroup)));
  const teacherSubjects = Array.from(new Set(assignedClasses.map((c) => c.subject)));
  const classDropdownOptions = teacherClassGroups.length > 0 ? teacherClassGroups : CLASS_GROUPS;
  const subjectDropdownOptions = teacherSubjects.length > 0 ? teacherSubjects : SUBJECT_OPTIONS;

  const openCreateBuilder = () => {
    setEditingId(null);
    setFormError(null);
    setTitle("");
    setDescription("");
    setAssessmentType("daily");
    setClassGroup(classDropdownOptions[0] || "");
    setSubject(subjectDropdownOptions[0] || "");
    setChapterTitle(CHAPTER_OPTIONS[0]?.title || "");
    setShuffleQuestions(false);
    setDueAt("2027-01-15T23:59");
    setStatus("published");
    setQuestions(
      distributeQuestionScores([createEmptyQuestion(1, "multiple_choice")])
    );
    setShowBuilder(true);
  };

  const openEditBuilder = (record: AssessmentRecord) => {
    setEditingId(record.id);
    setFormError(null);
    setTitle(record.title);
    setDescription(record.description);
    setAssessmentType(record.assessmentType);
    setClassGroup(record.classGroup);
    setSubject(record.subject);
    setChapterTitle(record.chapterTitle || "");
    setShuffleQuestions(record.shuffleQuestions);
    setDueAt(record.dueAt);
    setStatus(record.status);
    setQuestions(
      record.questions.map((q) => ({
        ...q,
        options: [...q.options],
      }))
    );
    setShowBuilder(true);
  };

  const addQuestion = (type: QuestionType) => {
    setQuestions((prev) =>
      distributeQuestionScores([
        ...prev,
        createEmptyQuestion(prev.length + 1, type),
      ])
    );
  };

  const updateQuestion = (
    idx: number,
    patch: Partial<AssessmentQuestionInput>
  ) => {
    setQuestions((prev) => {
      const updated = prev.map((q, i) => {
        if (i !== idx) return q;
        const next = { ...q, ...patch };
        if (
          patch.questionType &&
          patch.questionType === "multiple_choice" &&
          next.options.length < 2
        ) {
          next.options = ["", "", "", ""];
        }
        return next;
      });
      return patch.questionType ? distributeQuestionScores(updated) : updated;
    });
  };

  const handleQuestionImageUpload = (idx: number, file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawUrl) return;
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 800;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          updateQuestion(idx, { imageDataUrl: canvas.toDataURL("image/jpeg", 0.82) });
        } else {
          updateQuestion(idx, { imageDataUrl: rawUrl });
        }
      };
      img.onerror = () => updateQuestion(idx, { imageDataUrl: rawUrl });
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    const copy = [...questions];
    const temp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = temp;
    setQuestions(copy.map((q, i) => ({ ...q, sequence: i + 1 })));
  };

  const removeQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) =>
      distributeQuestionScores(
        prev
          .filter((_, i) => i !== idx)
          .map((q, i) => ({ ...q, sequence: i + 1 }))
      )
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateAssessmentPayload({
      title,
      description,
      assessmentType,
      classGroup,
      subject,
      chapterTitle,
      shuffleQuestions,
      dueAt,
      status,
      questions,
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

    const res = await fetch("/api/assessments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        id: editingId || undefined,
        ...validation.data,
      }),
    });

    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFormError(json.error || "Gagal menyimpan tugas ke database.");
      return;
    }

    setShowBuilder(false);
    setEditingId(null);
    await loadServerAssessments();
  };

  const cycleStatus = async (id: string) => {
    const target = assessments.find((a) => a.id === id);
    if (!target) return;
    const next: AssessmentStatus =
      target.status === "draft"
        ? "published"
        : target.status === "published"
        ? "closed"
        : "draft";

    const client = getSupabaseBrowserClient();
    const sessionRes = client ? await client.auth.getSession() : null;
    const token = sessionRes?.data.session?.access_token;
    if (token) {
      await fetch("/api/assessments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...target,
          status: next,
        }),
      });
      await loadServerAssessments();
    }
  };

  const handleDeleteAssessment = async (asm: AssessmentRecord) => {
    if (!window.confirm(`Hapus tugas/soal "${asm.title}"?`)) return;
    const client = getSupabaseBrowserClient();
    const sessionRes = client ? await client.auth.getSession() : null;
    const token = sessionRes?.data.session?.access_token;
    if (!token) return;
    const res = await fetch(`/api/assessments?id=${encodeURIComponent(asm.id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await loadServerAssessments();
    }
  };

  const handleSaveManualGrade = (attemptId: string) => {
    const rawScore = Number(manualScores[attemptId]);
    if (!Number.isFinite(rawScore) || rawScore < 0) return;

    const updated = attempts.map((att) => {
      if (att.id !== attemptId) return att;
      return {
        ...att,
        status: "graded" as const,
        finalScore: rawScore,
        feedback: (manualFeedbacks[attemptId] || att.feedback || "").trim(),
      };
    });
    setAttempts(updated);
    saveAssessmentAttempts(updated);
  };

  const reviewAssessment = assessments.find((a) => a.id === reviewAssessmentId) || null;
  const reviewAttempts = reviewAssessment
    ? attempts.filter((att) => att.assessmentId === reviewAssessment.id)
    : [];

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
      <Layout>
        <div className="space-y-6">
          {/* Header */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <FileText className="w-6 h-6 text-[var(--pk-primary)]" />
                Asesmen &amp; Tugas Pembelajaran
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Buat tugas harian, sumatif per BAB, UTS/UAS dengan 4 tipe soal (Pilihan Ganda, Isian Singkat, Uraian, Custom) serta koreksi otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateBuilder}
              className="flex items-center justify-center gap-2 px-4 py-2.5 pk-gradient-bg hover:opacity-95 text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              Buat Asesmen Baru
            </button>
          </div>

          {/* Daftar Asesmen (Sticky Stacking Cards) */}
          <div className="space-y-4 pb-16">
            {assessments.map((asm, idx) => {
              const totalMaxScore = asm.questions.reduce(
                (sum, q) => sum + q.maxScore,
                0
              );
              const asmAttempts = attempts.filter(
                (att) => att.assessmentId === asm.id
              );

              return (
                <div
                  key={asm.id}
                  style={{ top: `${Math.min(idx, 4) * 6 + 68}px`, zIndex: idx + 1 }}
                  className="sticky bg-[var(--pk-surface)] p-5 sm:p-6 rounded-3xl border border-[var(--pk-border)] shadow-md hover:shadow-xl transition-all duration-200 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                          {ASSESSMENT_TYPE_LABELS[asm.assessmentType]}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)]">
                          {asm.subject} • {asm.classGroup}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            asm.status === "published"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : asm.status === "closed"
                              ? "bg-red-500/15 text-red-600"
                              : "bg-slate-500/15 text-[var(--pk-muted)]"
                          }`}
                        >
                          {asm.status === "published"
                            ? "Diterbitkan"
                            : asm.status === "closed"
                            ? "Ditutup"
                            : "Draft"}
                        </span>
                        {asm.shuffleQuestions && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600">
                            <Shuffle className="w-3 h-3" />
                            Soal Diacak
                          </span>
                        )}
                      </div>

                      <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                        {asm.title}
                      </h2>
                      {asm.description && (
                        <p className="text-xs text-[var(--pk-muted)] leading-relaxed max-w-3xl">
                          {asm.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setReviewAssessmentId(asm.id)}
                        className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer flex items-center gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                        Attempt ({asmAttempts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditBuilder(asm)}
                        className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                        Edit Soal
                      </button>
                      <button
                        type="button"
                        onClick={() => cycleStatus(asm.id)}
                        className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-primary)] hover:bg-[var(--pk-hover)] cursor-pointer flex items-center gap-1.5"
                      >
                        {asm.status === "published" ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : asm.status === "closed" ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        Ubah Status
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAssessment(asm)}
                        className="px-3 py-1.5 rounded-xl border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer flex items-center gap-1.5"
                        title="Hapus tugas"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--pk-border)] flex flex-wrap items-center gap-3 text-xs text-[var(--pk-muted)]">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                      <Calendar className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                      Batas: {asm.dueAt.replace("T", " ")}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] font-semibold text-[var(--pk-text)]">
                      {asm.questions.length} Soal • Skor Maks {totalMaxScore}
                    </span>
                    {asm.chapterTitle && (
                      <span className="text-xs font-medium text-[var(--pk-muted)]">
                        Acuan: {asm.chapterTitle}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Modal Review & Penilaian Attempt Siswa */}
          {reviewAssessment && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Daftar Attempt — ${reviewAssessment.title}`}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-3xl w-full p-6 shadow-2xl max-h-[88vh] overflow-y-auto space-y-4">
                <div className="flex items-start justify-between gap-4 border-b border-[var(--pk-border)] pb-3">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--pk-text)]">
                      Daftar Attempt — {reviewAssessment.title}
                    </h3>
                    <p className="text-xs text-[var(--pk-muted)]">
                      Skor objektif (PG &amp; Isian Singkat) dihitung otomatis; Anda dapat memberi nilai akhir &amp; umpan balik untuk soal Uraian/Custom.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewAssessmentId(null)}
                    aria-label="Tutup daftar attempt"
                    className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {reviewAttempts.length === 0 ? (
                  <p className="text-sm text-[var(--pk-muted)] py-8 text-center">
                    Belum ada siswa yang mengerjakan asesmen ini.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {reviewAttempts.map((att) => (
                      <div
                        key={att.id}
                        className="p-4 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[var(--pk-text)]">
                              {att.studentName}
                            </p>
                            <p className="text-[11px] text-[var(--pk-muted)]">
                              Mulai: {att.startedAt.slice(0, 16).replace("T", " ")}
                              {att.submittedAt
                                ? ` • Kumpul: ${att.submittedAt.slice(0, 16).replace("T", " ")}`
                                : ""}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                            Skor Otomatis: {att.autoScore}
                            {typeof att.finalScore === "number"
                              ? ` | Final: ${att.finalScore}`
                              : ""}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs">
                          {reviewAssessment.questions.map((q) => (
                            <div
                              key={q.id}
                              className="p-2.5 rounded-xl bg-[var(--pk-surface)] border border-[var(--pk-border)]"
                            >
                              <p className="font-semibold text-[var(--pk-text)]">
                                {q.sequence}. [{QUESTION_TYPE_LABELS[q.questionType]}] {q.prompt}
                              </p>
                              <p className="text-[var(--pk-muted)] mt-1">
                                Jawaban Siswa:{" "}
                                <strong className="text-[var(--pk-text)]">
                                  {att.answers[q.id] || "(Kosong)"}
                                </strong>
                              </p>
                            </div>
                          ))}
                        </div>

                        {typeof att.aiRecommendedScore === "number" && (
                          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5 min-w-0">
                              <p className="font-bold text-amber-800">
                                Rekomendasi Asisten Koreksi AI: Skor {att.aiRecommendedScore}
                              </p>
                              {att.aiFeedback && (
                                <p className="text-amber-700 truncate">
                                  {att.aiFeedback}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setManualScores((prev) => ({
                                  ...prev,
                                  [att.id]: String(att.aiRecommendedScore),
                                }));
                                if (att.aiFeedback) {
                                  setManualFeedbacks((prev) => ({
                                    ...prev,
                                    [att.id]: att.aiFeedback || "",
                                  }));
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold shrink-0 cursor-pointer hover:bg-amber-700"
                            >
                              Gunakan Rekomendasi AI
                            </button>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
                          <input
                            type="number"
                            min={0}
                            placeholder={`Nilai Akhir (mis. ${att.autoScore})`}
                            value={
                              manualScores[att.id] ??
                              (typeof att.finalScore === "number"
                                ? String(att.finalScore)
                                : "")
                            }
                            onChange={(e) =>
                              setManualScores((prev) => ({
                                ...prev,
                                [att.id]: e.target.value,
                              }))
                            }
                            className="sm:col-span-4 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-xs text-[var(--pk-text)]"
                          />
                          <input
                            type="text"
                            placeholder="Catatan / umpan balik guru..."
                            value={manualFeedbacks[att.id] ?? (att.feedback || "")}
                            onChange={(e) =>
                              setManualFeedbacks((prev) => ({
                                ...prev,
                                [att.id]: e.target.value,
                              }))
                            }
                            className="sm:col-span-6 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-xs text-[var(--pk-text)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveManualGrade(att.id)}
                            className="sm:col-span-2 px-3 py-2 rounded-xl pk-gradient-bg text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1"
                          >
                            <Award className="w-3.5 h-3.5" />
                            Nilai
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Modal Builder Asesmen (4 Jenis Soal) */}
          {showBuilder && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingId ? "Edit Asesmen & Soal" : "Builder Asesmen Baru"}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-5xl w-full p-6 md:p-8 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-[var(--pk-border)] pb-4">
                  <div>
                    <h3 className="text-xl font-bold text-[var(--pk-text)]">
                      {editingId ? "Edit Asesmen & Soal" : "Builder Asesmen Baru"}
                    </h3>
                    <p className="text-xs text-[var(--pk-muted)] mt-1">
                      Atur target kelas/mapel, tipe asesmen, dan susun soal Pilihan Ganda, Isian Singkat, Uraian, atau Custom.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBuilder(false)}
                    aria-label="Tutup builder"
                    className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSave} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Judul Asesmen
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Contoh: Sumatif BAB 2 Turunan Fungsi"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Jenis Asesmen
                      </label>
                      <select
                        value={assessmentType}
                        onChange={(e) =>
                          setAssessmentType(e.target.value as AssessmentType)
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm font-semibold"
                      >
                        {(
                          Object.keys(ASSESSMENT_TYPE_LABELS) as AssessmentType[]
                        ).map((k) => (
                          <option key={k} value={k}>
                            {ASSESSMENT_TYPE_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Kelas Target
                      </label>
                      <ScrollSelect
                        value={classGroup}
                        onChange={setClassGroup}
                        placeholder="Pilih Kelas Target"
                        options={classDropdownOptions.map((cg) => ({ value: cg, label: cg }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Mata Pelajaran
                      </label>
                      <ScrollSelect
                        value={subject}
                        onChange={setSubject}
                        placeholder="Pilih Mata Pelajaran"
                        options={subjectDropdownOptions.map((sub) => ({ value: sub, label: sub }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Batas Pengumpulan
                      </label>
                      <input
                        type="datetime-local"
                        value={dueAt}
                        onChange={(e) => setDueAt(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) =>
                          setStatus(e.target.value as AssessmentStatus)
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Diterbitkan</option>
                        <option value="closed">Ditutup</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Instruksi singkat pengerjaan untuk siswa..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                    />
                    <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--pk-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shuffleQuestions}
                        onChange={(e) => setShuffleQuestions(e.target.checked)}
                        className="w-4 h-4 rounded"
                      />
                      <Shuffle className="w-4 h-4 text-[var(--pk-primary)]" />
                      Acak urutan soal saat siswa mengerjakan
                    </label>
                  </div>

                  {/* Daftar Builder Soal */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[var(--pk-text)] uppercase">
                        Daftar Soal ({questions.length}) • Total Skor:{" "}
                        {questions.reduce((s, q) => s + Number(q.maxScore || 0), 0)}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]
                        ).map((qt) => (
                          <button
                            key={qt}
                            type="button"
                            onClick={() => addQuestion(qt)}
                            className="px-2.5 py-1.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] hover:border-[var(--pk-primary)] text-[11px] font-bold text-[var(--pk-text)] cursor-pointer"
                          >
                            + {QUESTION_TYPE_LABELS[qt]}
                          </button>
                        ))}
                      </div>
                    </div>

                    {questions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-lg pk-gradient-bg text-white text-xs font-bold">
                              Soal #{idx + 1}
                            </span>
                            <select
                              value={q.questionType}
                              onChange={(e) =>
                                updateQuestion(idx, {
                                  questionType: e.target.value as QuestionType,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-surface)] text-xs font-semibold text-[var(--pk-text)]"
                            >
                              {(
                                Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]
                              ).map((qt) => (
                                <option key={qt} value={qt}>
                                  {QUESTION_TYPE_LABELS[qt]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 rounded-lg bg-[var(--pk-surface)] border border-[var(--pk-border)] text-[11px] font-bold text-[var(--pk-primary)]">
                              Skor Otomatis: {q.maxScore}
                            </span>
                            <button
                              type="button"
                              onClick={() => moveQuestion(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Naikkan soal"
                              className="p-1 text-[var(--pk-muted)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveQuestion(idx, 1)}
                              disabled={idx === questions.length - 1}
                              aria-label="Turunkan soal"
                              className="p-1 text-[var(--pk-muted)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeQuestion(idx)}
                              disabled={questions.length <= 1}
                              aria-label="Hapus soal"
                              className="p-1 text-[var(--pk-muted)] hover:text-red-500 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          value={q.prompt}
                          onChange={(e) =>
                            updateQuestion(idx, { prompt: e.target.value })
                          }
                          placeholder="Tulis pertanyaan atau instruksi soal..."
                          className="w-full px-3.5 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-xs text-[var(--pk-text)]"
                          required
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-surface)] hover:border-[var(--pk-primary)] text-[11px] font-bold text-[var(--pk-text)] cursor-pointer">
                            <ImageIcon className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                            <span>{q.imageDataUrl ? "Ganti Gambar Soal" : "Tambah Gambar / Ilustrasi Soal"}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                handleQuestionImageUpload(idx, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                          {q.imageDataUrl && (
                            <button
                              type="button"
                              onClick={() => updateQuestion(idx, { imageDataUrl: undefined })}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-bold hover:bg-rose-50 cursor-pointer"
                            >
                              Hapus Gambar
                            </button>
                          )}
                        </div>
                        {q.imageDataUrl && (
                          <div className="rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] p-2 inline-block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={q.imageDataUrl}
                              alt={`Ilustrasi Soal ${idx + 1}`}
                              className="max-h-44 rounded-lg object-contain"
                            />
                          </div>
                        )}

                        {q.questionType === "multiple_choice" && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold text-[var(--pk-muted)]">
                              Opsi Pilihan Ganda &amp; Pilih Kunci Jawaban:
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options.map((opt, optIdx) => (
                                <div key={optIdx} className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name={`answer-key-${q.id}`}
                                    checked={Boolean(opt.trim()) && q.answerKey === opt.trim()}
                                    onChange={() =>
                                      updateQuestion(idx, {
                                        answerKey: opt.trim(),
                                      })
                                    }
                                    title="Tandai sebagai kunci jawaban"
                                  />
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const nextOptions = [...q.options];
                                      const oldTrimmed = nextOptions[optIdx].trim();
                                      nextOptions[optIdx] = e.target.value;
                                      updateQuestion(idx, {
                                        options: nextOptions,
                                        answerKey:
                                          q.answerKey === oldTrimmed
                                            ? e.target.value.trim()
                                            : q.answerKey,
                                      });
                                    }}
                                    placeholder={`Opsi ${String.fromCharCode(65 + optIdx)}`}
                                    className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-surface)] text-xs text-[var(--pk-text)]"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {q.questionType === "short_answer" && (
                          <div>
                            <label className="block text-[11px] font-bold text-[var(--pk-muted)] mb-1">
                              Kunci Jawaban (pisahkan variasi jawaban benar dengan tanda |, mis. 4|empat)
                            </label>
                            <input
                              type="text"
                              value={q.answerKey}
                              onChange={(e) =>
                                updateQuestion(idx, { answerKey: e.target.value })
                              }
                              placeholder="Contoh: 4|empat"
                              className="w-full px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-xs text-[var(--pk-text)]"
                            />
                          </div>
                        )}

                        {(q.questionType === "essay" || q.questionType === "custom") && (
                          <div>
                            <label className="block text-[11px] font-bold text-[var(--pk-muted)] mb-1">
                              Rubrik / Kriteria Penilaian
                            </label>
                            <textarea
                              rows={2}
                              value={q.rubric}
                              onChange={(e) =>
                                updateQuestion(idx, { rubric: e.target.value })
                              }
                              placeholder="Jelaskan indikator skor agar penilaian konsisten..."
                              className="w-full px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-xs text-[var(--pk-text)]"
                            />
                          </div>
                        )}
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
                      onClick={() => setShowBuilder(false)}
                      className="px-4 py-2.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl pk-gradient-bg text-white text-xs font-bold cursor-pointer"
                    >
                      {editingId ? "Simpan Perubahan" : "Simpan Asesmen"}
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
