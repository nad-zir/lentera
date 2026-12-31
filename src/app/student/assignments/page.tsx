"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  ASSESSMENT_TYPE_LABELS,
  QUESTION_TYPE_LABELS,
  gradeObjectiveQuestions,
  type AssessmentQuestionInput,
} from "@/lib/validation/assessments";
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
  Calendar,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Send,
  Award,
  AlertCircle,
} from "lucide-react";

const STUDENT_ROLES: UserRole[] = ["student"];
const STUDENT_CLASS_GROUP = "Paket C - IPS 1";

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export default function StudentAssignmentsPage() {
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttemptRecord[]>([]);
  const [studentId, setStudentId] = useState("");
  const [studentName, setStudentName] = useState("Murid");
  const [activeAssessment, setActiveAssessment] =
    useState<AssessmentRecord | null>(null);
  const [orderedQuestions, setOrderedQuestions] = useState<
    AssessmentQuestionInput[]
  >([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    setAssessments(loadSharedAssessments());
    setAttempts(loadAssessmentAttempts());
    try {
      const id = localStorage.getItem("user-id");
      const name = localStorage.getItem("user-name");
      if (id) setStudentId(id);
      if (name) setStudentName(name);
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }

    let active = true;
    async function loadServerAssessments() {
      const client = getSupabaseBrowserClient();
      if (!client) return;
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/assessments", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok || !active) return;
      const json = (await res.json()) as { assessments?: AssessmentRecord[] };
      if (active && Array.isArray(json.assessments)) {
        setAssessments(json.assessments);
        saveSharedAssessments(json.assessments);
      }
    }
    loadServerAssessments();
    return () => {
      active = false;
    };
  }, []);

  const availableAssessments = assessments.filter(
    (a) => a.status === "published" || a.status === "closed"
  );

  const getMyAttempt = (assessmentId: string) =>
    attempts.find(
      (att) => att.assessmentId === assessmentId && att.studentId === studentId
    );

  const startOrOpenAssessment = (asm: AssessmentRecord) => {
    const existing = getMyAttempt(asm.id);
    if (!existing) {
      const created: AssessmentAttemptRecord = {
        id: `att-${Date.now()}`,
        assessmentId: asm.id,
        studentId,
        studentName,
        startedAt: new Date().toISOString(),
        status: "in_progress",
        autoScore: 0,
        answers: {},
      };
      const updated = [created, ...attempts];
      setAttempts(updated);
      saveAssessmentAttempts(updated);
      setAnswers({});
    } else {
      setAnswers(existing.answers || {});
    }

    setOrderedQuestions(
      asm.shuffleQuestions ? shuffleArray(asm.questions) : asm.questions
    );
    setActiveAssessment(asm);
  };

  const handleAnswerChange = (questionId: string, value: string) => {
    const nextAnswers = { ...answers, [questionId]: value };
    setAnswers(nextAnswers);

    if (!activeAssessment) return;
    const updated = attempts.map((att) =>
      att.assessmentId === activeAssessment.id && att.studentId === studentId
        ? { ...att, answers: nextAnswers }
        : att
    );
    setAttempts(updated);
    saveAssessmentAttempts(updated);
  };

  const handleSubmitAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssessment) return;

    const summary = gradeObjectiveQuestions(activeAssessment.questions, answers);
    let aiEssayScore = 0;
    const aiFeedbackNotes: string[] = [];

    if (summary.pendingManualCount > 0) {
      const client = getSupabaseBrowserClient();
      const sessionRes = client ? await client.auth.getSession() : null;
      const token = sessionRes?.data.session?.access_token;
      const aiHeaders: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) aiHeaders.Authorization = `Bearer ${token}`;

      const manualQuestions = activeAssessment.questions.filter(
        (q) => q.questionType === "essay" || q.questionType === "custom"
      );

      for (const mq of manualQuestions) {
        const studentAns = (answers[mq.id] || "").trim();
        if (!studentAns) continue;
        try {
          const res = await fetch("/api/ai/generate", {
            method: "POST",
            headers: aiHeaders,
            body: JSON.stringify({
              featureType: "grading_assist",
              subject: activeAssessment.subject,
              topic: mq.prompt,
              rubric: mq.rubric || mq.answerKey || "",
              studentAnswer: studentAns,
              maxScore: mq.maxScore,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              recommendedScore?: number;
              draft?: string;
            };
            if (typeof data.recommendedScore === "number") {
              aiEssayScore += data.recommendedScore;
            }
            if (data.draft) {
              aiFeedbackNotes.push(
                `Soal #${mq.sequence}: ${data.draft.replace(/\n+/g, " ").slice(0, 180)}`
              );
            }
          }
        } catch {
          // Lanjutkan tanpa menghentikan pengumpulan tugas
        }
      }
    }

    const aiRecommendedTotal =
      summary.pendingManualCount > 0
        ? summary.autoScore + aiEssayScore
        : summary.autoScore;

    const updated = attempts.map((att) => {
      if (
        att.assessmentId !== activeAssessment.id ||
        att.studentId !== studentId
      ) {
        return att;
      }
      return {
        ...att,
        submittedAt: new Date().toISOString(),
        status: "graded" as const,
        autoScore: summary.autoScore,
        aiRecommendedScore:
          summary.pendingManualCount > 0 ? aiRecommendedTotal : undefined,
        aiFeedback:
          aiFeedbackNotes.length > 0 ? aiFeedbackNotes.join(" | ") : undefined,
        finalScore:
          summary.pendingManualCount === 0
            ? summary.autoScore
            : aiRecommendedTotal,
        feedback:
          summary.pendingManualCount > 0
            ? "Dinilai otomatis dengan mencocokkan soal & jawaban siswa (dapat disesuaikan guru)."
            : undefined,
        answers,
      };
    });

    setAttempts(updated);
    saveAssessmentAttempts(updated);
  };

  const activeAttempt = activeAssessment
    ? getMyAttempt(activeAssessment.id)
    : undefined;
  const isLocked =
    activeAttempt?.status === "submitted" ||
    activeAttempt?.status === "graded" ||
    activeAssessment?.status === "closed";

  return (
    <RoleGuard allowedRoles={STUDENT_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <FileText className="w-6 h-6 text-[var(--pk-primary)]" />
                Tugas &amp; Asesmen Saya
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Kelas {STUDENT_CLASS_GROUP} • Kerjakan tugas harian, sumatif BAB, maupun ujian dengan penilaian objektif otomatis.
              </p>
            </div>
          </div>

          {activeAssessment ? (
            <div className="bg-[var(--pk-surface)] p-6 md:p-8 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-6">
              <button
                type="button"
                onClick={() => setActiveAssessment(null)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Daftar Tugas
              </button>

              <div className="border-b border-[var(--pk-border)] pb-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                    {ASSESSMENT_TYPE_LABELS[activeAssessment.assessmentType]}
                  </span>
                  <span className="text-xs font-semibold text-[var(--pk-muted)]">
                    {activeAssessment.subject}
                  </span>
                </div>
                <h2 className="text-2xl font-display font-extrabold text-[var(--pk-text)]">
                  {activeAssessment.title}
                </h2>
                {activeAssessment.description && (
                  <p className="text-xs text-[var(--pk-muted)] leading-relaxed">
                    {activeAssessment.description}
                  </p>
                )}
              </div>

              {activeAttempt &&
                (activeAttempt.status === "submitted" ||
                  activeAttempt.status === "graded") && (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[var(--pk-text)] flex items-center gap-2">
                        <Award className="w-4 h-4 text-[var(--pk-primary)]" />
                        {activeAttempt.status === "graded"
                          ? `Nilai Akhir: ${activeAttempt.finalScore ?? activeAttempt.autoScore}`
                          : `Jawaban Terkumpul — Skor Objektif Sementara: ${activeAttempt.autoScore}`}
                      </p>
                      <p className="text-xs text-[var(--pk-muted)]">
                        {activeAttempt.status === "submitted"
                          ? "Soal Uraian / Custom sedang menunggu penilaian rubrik dari Guru."
                          : activeAttempt.feedback || "Penilaian selesai."}
                      </p>
                    </div>
                  </div>
                )}

              <form onSubmit={handleSubmitAttempt} className="space-y-5">
                {orderedQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-5 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--pk-primary)] uppercase">
                        Soal {idx + 1} • {QUESTION_TYPE_LABELS[q.questionType]}
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--pk-muted)]">
                        Bobot: {q.maxScore} poin
                      </span>
                    </div>

                    <p className="text-sm font-medium text-[var(--pk-text)] whitespace-pre-line">
                      {q.prompt}
                    </p>

                    {q.imageDataUrl && (
                      <div className="rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] p-2 inline-block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={q.imageDataUrl}
                          alt={`Ilustrasi Soal ${idx + 1}`}
                          className="max-h-60 rounded-lg object-contain"
                        />
                      </div>
                    )}

                    {q.questionType === "multiple_choice" && (
                      <div className="space-y-2 pt-1">
                        {q.options.map((opt, optIdx) => {
                          const selected = answers[q.id] === opt;
                          return (
                            <label
                              key={optIdx}
                              className={`flex items-center gap-3 p-3 rounded-xl border text-sm transition-colors ${
                                selected
                                  ? "border-[var(--pk-primary)] pk-gradient-soft font-semibold text-[var(--pk-text)]"
                                  : "border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)]"
                              } ${isLocked ? "opacity-80" : "cursor-pointer"}`}
                            >
                              <input
                                type="radio"
                                name={`q-${q.id}`}
                                value={opt}
                                checked={selected}
                                disabled={isLocked}
                                onChange={(e) =>
                                  handleAnswerChange(q.id, e.target.value)
                                }
                              />
                              <span>
                                {String.fromCharCode(65 + optIdx)}. {opt}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {q.questionType === "short_answer" && (
                      <input
                        type="text"
                        value={answers[q.id] || ""}
                        disabled={isLocked}
                        onChange={(e) =>
                          handleAnswerChange(q.id, e.target.value)
                        }
                        placeholder="Ketik jawaban singkat Anda..."
                        className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-sm text-[var(--pk-text)]"
                      />
                    )}

                    {(q.questionType === "essay" ||
                      q.questionType === "custom") && (
                      <div className="space-y-2">
                        {q.rubric && (
                          <p className="text-[11px] text-[var(--pk-muted)] italic">
                            Kriteria penilaian: {q.rubric}
                          </p>
                        )}
                        <textarea
                          rows={4}
                          value={answers[q.id] || ""}
                          disabled={isLocked}
                          onChange={(e) =>
                            handleAnswerChange(q.id, e.target.value)
                          }
                          placeholder="Tulis jawaban lengkap Anda di sini..."
                          className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-sm text-[var(--pk-text)]"
                        />
                      </div>
                    )}
                  </div>
                ))}

                {!isLocked && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl pk-gradient-bg text-white text-sm font-bold shadow-md cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Kumpulkan Jawaban
                    </button>
                  </div>
                )}
              </form>
            </div>
          ) : (
            <div className="space-y-4 pb-16">
              {availableAssessments.length === 0 ? (
                <div className="bg-[var(--pk-surface)] p-8 rounded-2xl border border-[var(--pk-border)] text-center text-sm text-[var(--pk-muted)]">
                  Belum ada tugas atau asesmen yang diterbitkan untuk kelas Anda.
                </div>
              ) : (
                availableAssessments.map((asm, idx) => {
                  const att = getMyAttempt(asm.id);
                  const totalMaxScore = asm.questions.reduce(
                    (s, q) => s + q.maxScore,
                    0
                  );

                  return (
                    <div
                      key={asm.id}
                      style={{ top: `${Math.min(idx, 5) * 14 + 78}px`, zIndex: idx + 1 }}
                      className="sticky bg-[var(--pk-surface)] p-6 rounded-3xl border border-[var(--pk-border)] shadow-md hover:shadow-xl transition-all duration-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                            {ASSESSMENT_TYPE_LABELS[asm.assessmentType]}
                          </span>
                          <span className="text-xs font-semibold text-[var(--pk-muted)]">
                            {asm.subject}
                          </span>
                          {att?.status === "graded" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600">
                              <CheckCircle2 className="w-3 h-3" />
                              Dinilai: {att.finalScore ?? att.autoScore} /{" "}
                              {totalMaxScore}
                            </span>
                          ) : att?.status === "submitted" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600">
                              <Clock className="w-3 h-3" />
                              Terkumpul (Skor Objektif: {att.autoScore})
                            </span>
                          ) : att?.status === "in_progress" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-600">
                              <AlertCircle className="w-3 h-3" />
                              Sedang Dikerjakan
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/15 text-[var(--pk-muted)]">
                              Belum Dikerjakan
                            </span>
                          )}
                        </div>

                        <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                          {asm.title}
                        </h2>
                        <p className="text-xs text-[var(--pk-muted)] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                          Batas waktu: {asm.dueAt.replace("T", " ")} •{" "}
                          {asm.questions.length} Soal (Skor Maks {totalMaxScore})
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => startOrOpenAssessment(asm)}
                        className="px-5 py-2.5 rounded-xl pk-gradient-bg text-white text-xs font-bold shadow-md cursor-pointer shrink-0"
                      >
                        {att?.status === "submitted" || att?.status === "graded"
                          ? "Lihat Hasil"
                          : att?.status === "in_progress"
                          ? "Lanjutkan"
                          : "Mulai Kerjakan"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </Layout>
    </RoleGuard>
  );
}
