"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import type { AiFeatureType } from "@/lib/validation/ai";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  getCachedTeacherAssignments,
  fetchTeacherAssignments,
  type TeacherAssignedClass,
} from "@/lib/supabase/teacher-portal";
import { ScrollSelect } from "@/components/ui/scroll-select";
import {
  loadGeminiKeys,
  loadAiLogs,
  saveAiLogs,
  loadFreeAiEnabled,
  type AiGenerationLogRecord,
} from "@/lib/storage/ai-store";
import {
  CHAPTER_OPTIONS,
  CLASS_GROUPS,
  loadSharedMaterials,
  saveSharedMaterials,
  type MaterialRecord,
} from "@/lib/storage/materials-store";
import {
  loadSharedAssessments,
  saveSharedAssessments,
  type AssessmentRecord,
} from "@/lib/storage/assessments-store";
import { RichMaterialContent } from "@/components/materials/rich-material-content";
import {
  Sparkles,
  BookOpen,
  Image as ImageIcon,
  FileQuestion,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Copy,
  Loader2,
  Download,
  ArrowRight,
} from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];

const FEATURE_TABS: {
  id: AiFeatureType;
  label: string;
  desc: string;
  icon: typeof BookOpen;
}[] = [
  {
    id: "material_draft",
    label: "Materi & Dokumen (.doc)",
    desc: "Buat isi materi buku pelajaran digital lengkap & dokumen (.doc) siap unduh.",
    icon: BookOpen,
  },
  {
    id: "questions",
    label: "Generator Soal",
    desc: "Buat soal dengan posisi jawaban acak (A/B/C/D) lalu langsung masuk ke Tugas.",
    icon: FileQuestion,
  },
];

export default function TeacherAiGeneratorPage() {
  const [activeTab, setActiveTab] = useState<AiFeatureType>("material_draft");
  const [activeKeyCount, setActiveKeyCount] = useState(0);
  const [freeAiEnabled, setFreeAiEnabled] = useState(true);
  const [logs, setLogs] = useState<AiGenerationLogRecord[]>([]);

  const [assignedClasses, setAssignedClasses] = useState<TeacherAssignedClass[]>([]);
  const [chapterList, setChapterList] = useState<
    { id: string; subjectId: string; title: string; objectives: string[] }[]
  >([]);
  const [selectedChapterId, setSelectedChapterId] = useState("");
  const [isLoadingAssignments, setIsLoadingAssignments] = useState(true);
  const [isPushingDraft, setIsPushingDraft] = useState(false);
  const [subject, setSubject] = useState("");
  const [classGroup, setClassGroup] = useState("");
  const [topic, setTopic] = useState("");
  const [objectives, setObjectives] = useState("");
  const [includeIllustration, setIncludeIllustration] = useState(true);
  const [subheadingStyle, setSubheadingStyle] = useState<
    "bold" | "underline" | "italic" | "bold_underline"
  >("bold");
  const [questionType, setQuestionType] = useState<
    "multiple_choice" | "short_answer" | "essay" | "custom"
  >("multiple_choice");
  const [questionCount, setQuestionCount] = useState(3);
  const [rubric, setRubric] = useState("");
  const [studentAnswer, setStudentAnswer] = useState("");
  const [maxScore, setMaxScore] = useState(25);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    text: string;
    href?: string;
    linkLabel?: string;
  } | null>(null);
  const [currentDraft, setCurrentDraft] = useState<AiGenerationLogRecord | null>(
    null
  );
  const [copiedNotice, setCopiedNotice] = useState(false);

  useEffect(() => {
    const keys = loadGeminiKeys();
    setActiveKeyCount(keys.filter((k) => k.isActive).length);
    setFreeAiEnabled(loadFreeAiEnabled());
    setLogs(loadAiLogs());

    const cached = getCachedTeacherAssignments();
    if (cached.length > 0) {
      setAssignedClasses(cached);
      setSubject((prev) => prev || cached[0].subject);
      setClassGroup((prev) => prev || cached[0].classGroup);
      setIsLoadingAssignments(false);
    }

    let active = true;
    async function loadInitial() {
      try {
        const client = getSupabaseBrowserClient();
        const sessionRes = client ? await client.auth.getSession() : null;
        const token = sessionRes?.data.session?.access_token;

        const [rows, chRes] = await Promise.all([
          fetchTeacherAssignments(),
          token
            ? fetch("/api/teacher/chapters", {
                cache: "no-store",
                headers: { Authorization: `Bearer ${token}` },
              })
            : Promise.resolve(null),
        ]);

        if (!active) return;
        setAssignedClasses(rows);
        if (rows.length > 0) {
          setSubject((prev) =>
            prev && rows.some((r) => r.subject === prev) ? prev : rows[0].subject
          );
          setClassGroup((prev) =>
            prev && rows.some((r) => r.classGroup === prev) ? prev : rows[0].classGroup
          );
        }

        if (chRes && chRes.ok) {
          const chJson = (await chRes.json()) as {
            chapters?: Array<{
              id: string;
              subject_id: string;
              title: string;
              learning_objectives?: Array<{ description: string; sequence: number }>;
            }>;
          };
          const mapped = (chJson.chapters ?? []).map((c) => ({
            id: c.id,
            subjectId: c.subject_id,
            title: c.title,
            objectives: (c.learning_objectives ?? [])
              .sort((a, b) => a.sequence - b.sequence)
              .map((o) => o.description),
          }));
          setChapterList(mapped);
          if (mapped.length > 0) {
            setSelectedChapterId((prev) =>
              prev && mapped.some((m) => m.id === prev) ? prev : mapped[0].id
            );
          }
        }
      } finally {
        if (active) setIsLoadingAssignments(false);
      }
    }
    loadInitial();

    return () => {
      active = false;
    };
  }, []);

  const teacherSubjects = Array.from(new Set(assignedClasses.map((c) => c.subject)));
  const selectedSubjectId =
    assignedClasses.find((c) => c.subject === subject)?.subjectId || "";
  const filteredChapters = chapterList.filter(
    (c) => !selectedSubjectId || c.subjectId === selectedSubjectId
  );
  const teacherClassGroups = Array.from(
    new Set(
      assignedClasses
        .filter((c) => !subject || c.subject === subject)
        .map((c) => c.classGroup)
    )
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    setActionNotice(null);
    setCopiedNotice(false);

    try {
      const client = getSupabaseBrowserClient();
      const sessionRes = client ? await client.auth.getSession() : null;
      const token = sessionRes?.data.session?.access_token;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers,
        body: JSON.stringify({
          featureType: activeTab,
          subject,
          classGroup,
          topic,
          objectives,
          includeIllustration: false,
          questionType,
          questionCount,
          rubric,
          studentAnswer,
          maxScore,
          useFreeAi: freeAiEnabled,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        draft?: string;
        modelName?: string;
        keyLabel?: string;
        provider?: "google-gemini" | "free-ai";
        imageDataUrl?: string;
        structuredQuestions?: AiGenerationLogRecord["structuredQuestions"];
      };

      if (!res.ok || !data.draft) {
        setError(data.error || "Gagal menghasilkan draft AI.");
        setIsGenerating(false);
        return;
      }

      const teacherName =
        (typeof window !== "undefined" &&
          window.localStorage.getItem("user-name")) ||
        "Drs. H. Ahmad Fauzi";

      const newLog: AiGenerationLogRecord = {
        id: `ailog-${Date.now()}`,
        teacherName,
        provider: data.provider || "google-gemini",
        modelName: data.modelName || "gemini-2.5-flash",
        featureType: activeTab,
        promptSummary: `${subject} — ${topic}`,
        resultText: data.draft,
        imageDataUrl: data.imageDataUrl,
        structuredQuestions: data.structuredQuestions,
        status: "draft",
        keyLabel: data.keyLabel || "Google AI Studio",
        createdAt: new Date().toISOString().slice(0, 16),
      };

      const updatedLogs = [newLog, ...logs];
      setLogs(updatedLogs);
      saveAiLogs(updatedLogs);
      setCurrentDraft(newLog);
    } catch {
      setError("Terjadi kesalahan jaringan saat menghubungi layanan AI.");
    } finally {
      setIsGenerating(false);
    }
  };

  const buildWordDocDataUrl = (titleText: string, bodyText: string, imgUrl?: string): string => {
    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const formatInline = (s: string) =>
      esc(s)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/__(.+?)__/g, "<u>$1</u>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>");

    const headingCss =
      subheadingStyle === "underline"
        ? "font-weight:normal;text-decoration:underline;"
        : subheadingStyle === "italic"
        ? "font-weight:600;font-style:italic;"
        : subheadingStyle === "bold_underline"
        ? "font-weight:bold;text-decoration:underline;"
        : "font-weight:bold;";

    const lines = bodyText.split(/\r?\n/);
    const htmlBlocks: string[] = [];
    let inList = false;

    const closeList = () => {
      if (inList) {
        htmlBlocks.push("</ul>");
        inList = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }
      if (line.startsWith("### ")) {
        closeList();
        htmlBlocks.push(`<h3 style="color:#065f46;margin-top:16px;margin-bottom:6px;font-size:13.5pt;${headingCss}">${formatInline(line.slice(4))}</h3>`);
      } else if (line.startsWith("## ")) {
        closeList();
        htmlBlocks.push(`<h2 style="color:#064e3b;border-bottom:1px solid #d1fae5;padding-bottom:4px;margin-top:20px;margin-bottom:8px;font-size:15.5pt;${headingCss}">${formatInline(line.slice(3))}</h2>`);
      } else if (line.startsWith("# ")) {
        closeList();
        htmlBlocks.push(`<h2 style="color:#064e3b;margin-top:20px;margin-bottom:8px;font-size:15.5pt;${headingCss}">${formatInline(line.slice(2))}</h2>`);
      } else if (/^[-*•]\s+/.test(line)) {
        if (!inList) {
          htmlBlocks.push(`<ul style="margin:8px 0 12px 20px;">`);
          inList = true;
        }
        htmlBlocks.push(`<li style="margin-bottom:4px;">${formatInline(line.replace(/^[-*•]\s+/, ""))}</li>`);
      } else {
        closeList();
        htmlBlocks.push(`<p style="margin:0 0 10px 0;text-align:justify;">${formatInline(line)}</p>`);
      }
    }
    closeList();

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(titleText)}</title></head><body style="font-family:Calibri,Arial,sans-serif;font-size:11.5pt;color:#1e293b;line-height:1.65;padding:28px;">${
      imgUrl ? `<p style="margin-bottom:18px;"><img src="${imgUrl}" width="560" style="width:100%;max-width:560px;height:auto;border-radius:10px;" alt="Ilustrasi Materi"/></p>` : ""
    }<div>${htmlBlocks.join("\n")}</div></body></html>`;
    return `data:application/msword;charset=utf-8,${encodeURIComponent(html)}`;
  };

  const handleDownloadDoc = (draftRecord: AiGenerationLogRecord) => {
    const docUrl = buildWordDocDataUrl(
      draftRecord.promptSummary,
      draftRecord.resultText,
      draftRecord.imageDataUrl
    );
    const link = document.createElement("a");
    link.href = docUrl;
    link.download = `materi-${draftRecord.promptSummary.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.doc`;
    link.click();
  };

  const approveAndPushDraft = async (draftRecord: AiGenerationLogRecord) => {
    setError(null);
    setActionNotice(null);

    const [, parsedTopic] = draftRecord.promptSummary.split(" — ");
    const cleanTopic = (parsedTopic || topic || "Materi AI").trim();
    const matchedChapter =
      filteredChapters.find((c) => c.id === selectedChapterId) ||
      filteredChapters[0] ||
      chapterList[0];

    if (!matchedChapter && (draftRecord.featureType === "material_draft" || draftRecord.featureType === "illustration")) {
      setError("Pilih atau buat minimal 1 BAB terlebih dahulu di menu BAB & TP agar materi dapat disimpan ke database.");
      return;
    }

    setIsPushingDraft(true);
    try {
      const client = getSupabaseBrowserClient();
      const sessionRes = client ? await client.auth.getSession() : null;
      const token = sessionRes?.data.session?.access_token;
      if (!token) {
        setError("Sesi autentikasi tidak ditemukan. Silakan masuk ulang.");
        return;
      }

      if (
        draftRecord.featureType === "material_draft" ||
        draftRecord.featureType === "illustration"
      ) {
        const now = new Date();
        const end = new Date(now.getTime() + 90 * 60_000);
        const pad = (n: number) => String(n).padStart(2, "0");
        const fmt = (d: Date) =>
          `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
            d.getHours()
          )}:${pad(d.getMinutes())}`;

        const res = await fetch("/api/materials", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            chapterId: matchedChapter!.id,
            classGroup,
            title:
              draftRecord.featureType === "illustration"
                ? `Ilustrasi: ${cleanTopic}`
                : cleanTopic,
            content: draftRecord.resultText,
            meetingNo: 1,
            startAt: fmt(now),
            endAt: fmt(end),
            releaseAt: fmt(now),
            status: "draft",
            attachments: [],
          }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(json.error || "Gagal menyimpan materi ke database.");
          return;
        }

        const updatedLogs = logs.map((l) =>
          l.id === draftRecord.id ? { ...l, status: "approved" as const } : l
        );
        setLogs(updatedLogs);
        saveAiLogs(updatedLogs);
        setCurrentDraft({ ...draftRecord, status: "approved" });

        setActionNotice({
          text: `Draft "${cleanTopic}" berhasil disimpan ke BAB "${matchedChapter!.title}" (status Draft) di menu Materi.`,
          href: "/teacher/materials",
          linkLabel: "Buka Halaman Materi",
        });
        return;
      }

      if (draftRecord.featureType === "questions") {
        const qs =
          draftRecord.structuredQuestions &&
          draftRecord.structuredQuestions.length > 0
            ? draftRecord.structuredQuestions
            : [
                {
                  questionType: "essay" as const,
                  prompt: draftRecord.resultText,
                  options: [],
                  answerKey: "",
                  rubric: "Sesuai kunci jawaban guru.",
                  maxScore: 100,
                },
              ];

        const due = new Date(Date.now() + 7 * 86_400_000);
        const pad = (n: number) => String(n).padStart(2, "0");
        const dueAt = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(
          due.getDate()
        )}T23:59`;

        const res = await fetch("/api/assessments", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            chapterId: matchedChapter?.id || undefined,
            title: `Latihan AI: ${cleanTopic}`,
            description: `Dibuat dengan bantuan ${draftRecord.modelName}${
              matchedChapter ? ` • ${matchedChapter.title}` : ""
            } — tinjau kembali soal sebelum diterbitkan.`,
            assessmentType: "daily",
            classGroup,
            subject,
            shuffleQuestions: false,
            dueAt,
            status: "draft",
            questions: qs.map((q, idx) => ({
              sequence: idx + 1,
              questionType: q.questionType,
              prompt: q.prompt,
              options: q.options,
              answerKey: q.answerKey,
              rubric: q.rubric,
              maxScore: q.maxScore,
            })),
          }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(json.error || "Gagal menyimpan soal ke database Tugas.");
          return;
        }

        const updatedLogs = logs.map((l) =>
          l.id === draftRecord.id ? { ...l, status: "approved" as const } : l
        );
        setLogs(updatedLogs);
        saveAiLogs(updatedLogs);
        setCurrentDraft({ ...draftRecord, status: "approved" });

        setActionNotice({
          text: `Draft soal "Latihan AI: ${cleanTopic}" (${qs.length} butir) berhasil disimpan ke menu Tugas sebagai Draft.`,
          href: "/teacher/assignments",
          linkLabel: "Buka Halaman Tugas",
        });
        return;
      }

      setActionNotice({
        text: "Rekomendasi koreksi disetujui sebagai acuan penilaian.",
      });
    } finally {
      setIsPushingDraft(false);
    }
  };

  const rejectDraft = (id: string) => {
    const updated = logs.map((l) =>
      l.id === id ? { ...l, status: "rejected" as const } : l
    );
    setLogs(updated);
    saveAiLogs(updated);
    if (currentDraft?.id === id) {
      setCurrentDraft({ ...currentDraft, status: "rejected" });
    }
  };

  const handleCopyDraft = async () => {
    if (!currentDraft) return;
    try {
      await navigator.clipboard.writeText(currentDraft.resultText);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      // Abaikan bila clipboard ditolak browser
    }
  };

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
      <Layout>
        <div className="space-y-6">
          {/* Header */}
          <div className="bg-[var(--pk-surface)] p-5 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--pk-primary)]/10 text-[var(--pk-primary)] text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  AI Workspace Guru
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 text-[11px] font-bold">
                  {activeKeyCount} Key Gemini Aktif
                </span>
                {freeAiEnabled && (
                  <span className="px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-700 text-[11px] font-bold">
                    FreeAI Cadangan Aktif
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight">
                Generator Materi &amp; Soal AI
              </h1>
              <p className="text-xs sm:text-sm text-[var(--pk-muted)]">
                Susun draft materi ajar terstruktur (bold, italic, garis bawah, subjudul) serta soal evaluasi siap pakai.
              </p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-[11px] text-amber-800 max-w-md shrink-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Mode Draft Wajib Tinjau:</strong> Hasil AI berstatus <strong>Draft</strong> saat disetujui ke Materi atau Tugas agar dapat Anda sunting sebelum terbit.
              </p>
            </div>
          </div>

          {actionNotice && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {actionNotice.text}
              </span>
              {actionNotice.href && (
                <Link
                  href={actionNotice.href}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                >
                  {actionNotice.linkLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          )}

          {/* Feature Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEATURE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setError(null);
                  }}
                  className={`text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                    isSelected
                      ? "bg-[var(--pk-primary)] text-white border-[var(--pk-primary)] shadow-md"
                      : "bg-[var(--pk-surface)] text-[var(--pk-text)] border-[var(--pk-border)] hover:border-[var(--pk-primary)]/50"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </div>
                  <p
                    className={`text-[11px] leading-snug ${
                      isSelected ? "text-white/85" : "text-[var(--pk-muted)]"
                    }`}
                  >
                    {tab.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Form Prompt */}
            <form
              onSubmit={handleGenerate}
              className="lg:col-span-5 bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4"
            >
              <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
                Parameter Input AI
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    Mata Pelajaran
                  </label>
                  <ScrollSelect
                    value={subject}
                    onChange={(val) => {
                      setSubject(val);
                      const matching = assignedClasses.filter((c) => c.subject === val);
                      if (matching.length > 0 && !matching.some((c) => c.classGroup === classGroup)) {
                        setClassGroup(matching[0].classGroup);
                      }
                      const nextSubjId = matching[0]?.subjectId || "";
                      const subjChapters = chapterList.filter((c) => !nextSubjId || c.subjectId === nextSubjId);
                      setSelectedChapterId(subjChapters[0]?.id || "");
                    }}
                    placeholder={isLoadingAssignments ? "Memuat mapel..." : "Pilih Mata Pelajaran"}
                    options={(teacherSubjects.length > 0 ? teacherSubjects : []).map((s) => ({
                      value: s,
                      label: s,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    Kelas Tujuan
                  </label>
                  <ScrollSelect
                    value={classGroup}
                    onChange={setClassGroup}
                    placeholder={isLoadingAssignments ? "Memuat kelas..." : "Pilih Kelas Tujuan"}
                    options={(teacherClassGroups.length > 0 ? teacherClassGroups : []).map((cg) => ({
                      value: cg,
                      label: cg,
                    }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                  Pilih BAB Tujuan (dari BAB &amp; TP)
                </label>
                <ScrollSelect
                  value={selectedChapterId}
                  onChange={(val) => {
                    setSelectedChapterId(val);
                    const ch = filteredChapters.find((c) => c.id === val);
                    if (ch) {
                      if (!topic.trim()) setTopic(ch.title);
                      if (!objectives.trim() && ch.objectives.length > 0) {
                        setObjectives(ch.objectives.join("; "));
                      }
                    }
                  }}
                  placeholder={
                    isLoadingAssignments
                      ? "Memuat daftar BAB..."
                      : filteredChapters.length === 0
                      ? "Belum ada BAB untuk mapel ini"
                      : "Pilih BAB tujuan"
                  }
                  options={filteredChapters.map((c) => ({
                    value: c.id,
                    label: c.title,
                  }))}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                  {activeTab === "grading_assist" ? "Pertanyaan / Soal" : "Topik / Judul Materi"}
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={
                    activeTab === "grading_assist"
                      ? "Contoh: Jelaskan pengertian persamaan linear satu variabel!"
                      : "Contoh: Persamaan Linear Satu Variabel"
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                  required
                />
              </div>

              {(activeTab === "material_draft" ||
                activeTab === "illustration" ||
                activeTab === "questions") && (
                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    Tujuan Pembelajaran (TP) Acuan
                  </label>
                  <textarea
                    rows={2}
                    value={objectives}
                    onChange={(e) => setObjectives(e.target.value)}
                    placeholder="Opsional: Tempelkan TP dari BAB terkait..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                  />
                </div>
              )}

              {activeTab === "material_draft" && (
                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    Format Subjudul Materi (.doc)
                  </label>
                  <select
                    value={subheadingStyle}
                    onChange={(e) =>
                      setSubheadingStyle(
                        e.target.value as
                          | "bold"
                          | "underline"
                          | "italic"
                          | "bold_underline"
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                  >
                    <option value="bold">Tebal (Bold)</option>
                    <option value="underline">Garis Bawah (Underline)</option>
                    <option value="italic">Miring (Italic)</option>
                    <option value="bold_underline">Tebal + Garis Bawah</option>
                  </select>
                </div>
              )}

              {activeTab === "questions" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Jenis Soal
                    </label>
                    <select
                      value={questionType}
                      onChange={(e) =>
                        setQuestionType(
                          e.target.value as
                            | "multiple_choice"
                            | "short_answer"
                            | "essay"
                            | "custom"
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                    >
                      <option value="multiple_choice">Pilihan Ganda</option>
                      <option value="short_answer">Isian Singkat</option>
                      <option value="essay">Uraian</option>
                      <option value="custom">Custom Kombinasi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Jumlah Soal
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold"
                    />
                  </div>
                </div>
              )}

              {activeTab === "grading_assist" && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Kunci Jawaban / Kriteria Benar
                      </label>
                      <input
                        type="text"
                        value={rubric}
                        onChange={(e) => setRubric(e.target.value)}
                        placeholder="Contoh: Kalimat terbuka dengan satu variabel berpangkat satu"
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Skor Maks
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={maxScore}
                        onChange={(e) => setMaxScore(Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Jawaban Siswa
                    </label>
                    <textarea
                      rows={3}
                      value={studentAnswer}
                      onChange={(e) => setStudentAnswer(e.target.value)}
                      placeholder="Tempelkan jawaban siswa untuk langsung dicocokkan dan diberi nilai..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                      required
                    />
                  </div>
                </>
              )}

              {error && (
                <p className="text-xs font-bold text-red-600">{error}</p>
              )}

              <button
                type="submit"
                disabled={isGenerating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-sm font-bold shadow-md disabled:opacity-60 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Memproses dengan AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Hasilkan Draft AI
                  </>
                )}
              </button>
            </form>

            {/* Preview & Review Draft */}
            <div className="lg:col-span-7 bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex flex-col justify-between space-y-4 min-h-[460px]">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--pk-border)]">
                  <div>
                    <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
                      Pratinjau &amp; Persetujuan Draft
                    </h2>
                    <p className="text-[11px] text-[var(--pk-muted)]">
                      Format teks (bold, italic, garis bawah, subjudul) tampil sesuai hasil akhir di halaman Materi.
                    </p>
                  </div>
                  {currentDraft && (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)]">
                      {currentDraft.modelName}
                    </span>
                  )}
                </div>

                {currentDraft ? (
                  <div className="space-y-3">
                    {currentDraft.imageDataUrl && (
                      <div className="rounded-xl border border-[var(--pk-border)] overflow-hidden bg-[var(--pk-background)] p-2 space-y-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentDraft.imageDataUrl}
                          alt={`Ilustrasi ${currentDraft.promptSummary}`}
                          className="w-full rounded-lg object-contain max-h-[240px]"
                        />
                        <div className="flex flex-wrap justify-end gap-2">
                          <a
                            href={currentDraft.imageDataUrl}
                            download={`ilustrasi-${Date.now()}.${
                              currentDraft.imageDataUrl.includes("image/svg+xml") ? "svg" : "jpg"
                            }`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--pk-surface)] border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)]"
                          >
                            <Download className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                            Unduh Gambar
                          </a>
                        </div>
                      </div>
                    )}
                    <div className="p-5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] max-h-[440px] overflow-y-auto">
                      <RichMaterialContent content={currentDraft.resultText} />
                    </div>
                  </div>
                ) : (
                  <div className="p-10 rounded-xl bg-[var(--pk-background)] border border-dashed border-[var(--pk-border)] text-center space-y-2">
                    <Sparkles className="w-8 h-8 text-[var(--pk-primary)]/40 mx-auto" />
                    <p className="text-xs font-bold text-[var(--pk-text)]">
                      Belum ada draft yang dihasilkan
                    </p>
                    <p className="text-xs text-[var(--pk-muted)] max-w-sm mx-auto">
                      Pilih jenis fitur AI di atas, lengkapi mata pelajaran, kelas, dan topik pembelajaran, lalu klik &ldquo;Hasilkan Draft AI&rdquo; untuk meninjau hasilnya di sini.
                    </p>
                  </div>
                )}
              </div>

              {currentDraft && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--pk-border)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedNotice ? "Tersalin!" : "Salin Draft"}
                    </button>
                    {currentDraft.featureType === "material_draft" && (
                      <button
                        type="button"
                        onClick={() => handleDownloadDoc(currentDraft)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                        Unduh .doc
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => rejectDraft(currentDraft.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/10 text-red-600 text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Tolak
                    </button>
                    <button
                      type="button"
                      disabled={isPushingDraft}
                      onClick={() => approveAndPushDraft(currentDraft)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                    >
                      {isPushingDraft ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {isPushingDraft
                        ? "Menyimpan..."
                        : currentDraft.featureType === "material_draft" ||
                          currentDraft.featureType === "illustration"
                        ? "Setujui & Kirim ke Materi"
                        : currentDraft.featureType === "questions"
                        ? "Setujui & Kirim ke Tugas"
                        : "Setujui Rekomendasi"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Riwayat & Audit Log */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-3">
            <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
              Riwayat &amp; Status Persetujuan Draft AI ({logs.length})
            </h2>
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--pk-text)] truncate">
                      {log.promptSummary}
                    </p>
                    <p className="text-[11px] text-[var(--pk-muted)]">
                      {log.featureType} • {log.modelName} • {log.keyLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCurrentDraft(log)}
                      className="text-xs font-bold text-[var(--pk-primary)] hover:underline cursor-pointer"
                    >
                      Buka
                    </button>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        log.status === "approved"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : log.status === "rejected"
                          ? "bg-red-500/15 text-red-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {log.status === "approved"
                        ? "Disetujui"
                        : log.status === "rejected"
                        ? "Ditolak"
                        : "Draft"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Layout>
    </RoleGuard>
  );
}
