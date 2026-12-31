"use client";

import { useState, useEffect, useRef } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchWithMemoryCache, invalidateMemoryCache } from "@/lib/supabase/client-cache";
import { fetchTeacherAssignments, type TeacherAssignedClass } from "@/lib/supabase/teacher-portal";
import { ScrollSelect } from "@/components/ui/scroll-select";
import { RichMaterialContent } from "@/components/materials/rich-material-content";
import {
  validateMaterialPayload,
  validateAttachmentFile,
  isValidYoutubeUrl,
  splitMaterialParagraphs,
  type MaterialStatus,
  type MaterialAttachmentInput,
} from "@/lib/validation/materials";
import {
  saveSharedMaterials,
  type ChapterOption,
  type MaterialRecord,
} from "@/lib/storage/materials-store";
import {
  Book,
  Plus,
  Calendar,
  Youtube,
  FileText,
  FileSpreadsheet,
  Presentation,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  FileEdit,
  AlertCircle,
  Target,
  Trash2,
  Upload,
  Sparkles,
  Copy,
  X,
  RefreshCw,
} from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];

function formatFileSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getLocalDatetimeString(offsetMinutes: number = 0): string {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  if (file.size > 1.5 * 1024 * 1024) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : undefined);
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

function AttachmentBadgeIcon({ type }: { type: MaterialAttachmentInput["type"] }) {
  if (type === "pdf") return <FileText className="w-4 h-4 text-red-500 shrink-0" />;
  if (type === "word") return <FileText className="w-4 h-4 text-blue-600 shrink-0" />;
  if (type === "excel") return <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />;
  if (type === "powerpoint") return <Presentation className="w-4 h-4 text-orange-500 shrink-0" />;
  if (type === "image") return <ImageIcon className="w-4 h-4 text-purple-500 shrink-0" />;
  return <Youtube className="w-4 h-4 text-red-500 shrink-0" />;
}

export default function TeacherMaterialsPage() {
  const [assignedClasses, setAssignedClasses] = useState<TeacherAssignedClass[]>([]);
  const [chapterOptions, setChapterOptions] = useState<ChapterOption[]>([]);
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form states
  const [chapterId, setChapterId] = useState("");
  const [classGroup, setClassGroup] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const [meetingNo, setMeetingNo] = useState(1);
  const [startAt, setStartAt] = useState(() => getLocalDatetimeString(0));
  const [endAt, setEndAt] = useState(() => getLocalDatetimeString(90));
  const [releaseAt, setReleaseAt] = useState(() => getLocalDatetimeString(-5));
  const [status, setStatus] = useState<MaterialStatus>("published");
  const [attachments, setAttachments] = useState<MaterialAttachmentInput[]>([]);
  const [youtubeTitle, setYoutubeTitle] = useState("");
  const [youtubeInput, setYoutubeInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [filterClassGroup, setFilterClassGroup] = useState<string>("Semua");
  const [filterSubject, setFilterSubject] = useState<string>("Semua");
  const [copySource, setCopySource] = useState<MaterialRecord | null>(null);
  const [copyTargets, setCopyTargets] = useState<string[]>([]);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [isCopying, setIsCopying] = useState(false);

  const handleCopyMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!copySource || copyTargets.length === 0) return;
    setIsCopying(true);
    setCopyNotice(null);
    try {
      const client = getSupabaseBrowserClient();
      const sessionRes = client ? await client.auth.getSession() : null;
      const token = sessionRes?.data.session?.access_token;
      if (!token) return;

      const res = await fetch("/api/materials", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "copy",
          sourceMaterialId: copySource.id,
          classGroups: copyTargets,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        copiedCount?: number;
        error?: string;
      };
      if (res.ok) {
        setCopyNotice(
          `Materi "${copySource.title}" berhasil disalin ke ${json.copiedCount ?? copyTargets.length} kelas.`
        );
        setCopySource(null);
        setCopyTargets([]);
        await loadServerMaterials();
      } else {
        setFormError(json.error || "Gagal menyalin materi.");
      }
    } finally {
      setIsCopying(false);
    }
  };

  const getAuthToken = async (): Promise<string | null> => {
    const client = getSupabaseBrowserClient();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    if (data.session?.access_token) return data.session.access_token;
    await new Promise((r) => setTimeout(r, 300));
    const retry = await client.auth.getSession();
    return retry.data.session?.access_token ?? null;
  };

  const loadServerMaterials = async () => {
    invalidateMemoryCache("materials:list");
    const token = await getAuthToken();
    if (!token) return;
    const res = await fetch("/api/materials", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const json = (await res.json()) as { materials?: MaterialRecord[] };
    if (Array.isArray(json.materials)) {
      setMaterials(json.materials);
      saveSharedMaterials(json.materials);
    }
  };

  const loadAllData = async (manualRefresh = false) => {
    if (manualRefresh) setIsRefreshing(true);
    try {
      const token = await getAuthToken();
      if (!token) return;

      const [matJson, chJson, rows] = await Promise.all([
        fetchWithMemoryCache<{ materials?: MaterialRecord[] }>(
          "materials:list",
          async () => {
            const res = await fetch("/api/materials", {
              cache: "no-store",
              headers: { Authorization: `Bearer ${token}` },
            });
            return res.ok ? ((await res.json()) as { materials?: MaterialRecord[] }) : null;
          },
          { force: manualRefresh }
        ),
        fetchWithMemoryCache<{
          chapters?: Array<{
            id: string;
            subject_id: string;
            title: string;
            learning_objectives?: Array<{ id: string; sequence: number; description: string }>;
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
        fetchTeacherAssignments(),
      ]);

      if (matJson && Array.isArray(matJson.materials)) {
        setMaterials(matJson.materials);
        saveSharedMaterials(matJson.materials);
      }

      setAssignedClasses(rows);
      if (rows.length > 0) {
        setClassGroup((prev) =>
          rows.some((r) => r.classGroup === prev) ? prev : rows[0].classGroup
        );
      }

      if (chJson) {
        const subjNameById = new Map(rows.map((r) => [r.subjectId || "", r.subject]));
        const mappedChapters: ChapterOption[] = (chJson.chapters ?? []).map((c) => ({
          id: c.id,
          title: c.title,
          subject: subjNameById.get(c.subject_id) || "Mata Pelajaran",
          objectives: (c.learning_objectives ?? []).sort((a, b) => a.sequence - b.sequence),
        }));
        setChapterOptions(mappedChapters);
        if (mappedChapters.length > 0) {
          setChapterId((prev) =>
            mappedChapters.some((c) => c.id === prev) ? prev : mappedChapters[0].id
          );
        }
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

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qClass = params.get("classGroup");
      const qSubject = params.get("subject");
      if (qClass) {
        setClassGroup(qClass);
        setFilterClassGroup(qClass);
      }
      if (qSubject) {
        setFilterSubject(qSubject);
      }
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const teacherClassGroups = Array.from(new Set(assignedClasses.map((c) => c.classGroup)));
  const teacherSubjects = Array.from(new Set(assignedClasses.map((c) => c.subject)));
  const classDropdownOptions = teacherClassGroups;
  const subjectOptions = teacherSubjects;
  const filteredMaterials = materials.filter((m) => {
    const matchClass = filterClassGroup === "Semua" || m.classGroup === filterClassGroup;
    const matchSubject = filterSubject === "Semua" || m.subject === filterSubject;
    return matchClass && matchSubject;
  });

  const selectedChapter =
    chapterOptions.find((c) => c.id === chapterId) || chapterOptions[0];

  const handleFilesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const added: MaterialAttachmentInput[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const check = validateAttachmentFile(file.type, file.size, file.name);
      if (!check.ok) {
        setFormError(`${file.name}: ${check.error}`);
        e.target.value = "";
        return;
      }
      const previewDataUrl = await readFileAsDataUrl(file);
      added.push({
        id: `file-${Date.now()}-${i}`,
        type: check.data,
        title: file.name,
        urlOrName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        previewDataUrl,
      });
    }

    setAttachments((prev) => [...prev, ...added]);
    e.target.value = "";
  };

  const handleAddYoutube = () => {
    setFormError(null);
    const url = youtubeInput.trim();
    if (!url) return;
    if (!isValidYoutubeUrl(url)) {
      setFormError("Tautan YouTube harus menggunakan HTTPS dari youtube.com atau youtu.be.");
      return;
    }

    setAttachments((prev) => [
      ...prev,
      {
        id: `yt-${Date.now()}`,
        type: "youtube",
        title: youtubeTitle.trim() || "Video Pembelajaran YouTube",
        urlOrName: url,
      },
    ]);
    setYoutubeTitle("");
    setYoutubeInput("");
  };

  const removeAttachment = (id?: string) => {
    if (!id) return;
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const updateAttachmentPosition = (id: string | undefined, pos: number | null) => {
    if (!id) return;
    setAttachments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, insertAfterParagraph: pos } : a))
    );
  };

  const contentParagraphs = splitMaterialParagraphs(content);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedChapter) {
      setFormError("Buat BAB & Tujuan Pembelajaran terlebih dahulu sebelum membuat materi.");
      return;
    }

    const validation = validateMaterialPayload({
      chapterId: selectedChapter.id,
      classGroupId: classGroup,
      title,
      content,
      meetingNo,
      startAt,
      endAt,
      releaseAt,
      status,
      attachments,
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

    const res = await fetch("/api/materials", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        chapterId: selectedChapter.id,
        classGroup,
        title: validation.data.title,
        content: validation.data.content,
        meetingNo: validation.data.meetingNo,
        startAt: validation.data.startAt,
        endAt: validation.data.endAt,
        releaseAt: validation.data.releaseAt,
        status: validation.data.status,
        attachments: validation.data.attachments,
      }),
    });

    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFormError(json.error || "Gagal menyimpan materi ke database.");
      return;
    }

    await loadServerMaterials();

    setEditingId(null);
    setTitle("");
    setContent("");
    setAttachments([]);
    setYoutubeTitle("");
    setYoutubeInput("");
    setShowEditor(false);
  };

  const openCreateEditor = () => {
    setEditingId(null);
    setFormError(null);
    setTitle("");
    setContent("");
    setMeetingNo(1);
    setAttachments([]);
    setYoutubeTitle("");
    setYoutubeInput("");
    setStartAt(getLocalDatetimeString(0));
    setEndAt(getLocalDatetimeString(90));
    setReleaseAt(getLocalDatetimeString(-5));
    setStatus("published");
    setShowEditor(true);
  };

  const openEditEditor = (m: MaterialRecord) => {
    setEditingId(m.id);
    setFormError(null);
    setChapterId(m.chapterId);
    setClassGroup(m.classGroup);
    setTitle(m.title);
    setContent(m.content);
    setMeetingNo(m.meetingNo);
    setStartAt(m.startAt);
    setEndAt(m.endAt);
    setReleaseAt(m.releaseAt);
    setStatus(m.status);
    setAttachments(m.attachments.map((a) => ({ ...a })));
    setYoutubeTitle("");
    setYoutubeInput("");
    setShowEditor(true);
  };

  const cycleStatus = (id: string) => {
    const updated = materials.map((m) => {
      if (m.id !== id) return m;
      const next: MaterialStatus =
        m.status === "draft"
          ? "scheduled"
          : m.status === "scheduled"
          ? "published"
          : "draft";
      return { ...m, status: next };
    });
    setMaterials(updated);
    saveSharedMaterials(updated);
  };

  const handleDeleteMaterial = async (m: MaterialRecord) => {
    if (!window.confirm(`Hapus materi "${m.title}" dari kelas ${m.classGroup}?`)) return;
    setFormError(null);
    const token = await getAuthToken();
    if (!token) {
      setFormError("Sesi autentikasi tidak ditemukan.");
      return;
    }
    const res = await fetch(`/api/materials?id=${encodeURIComponent(m.id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFormError(json.error || "Gagal menghapus materi.");
      return;
    }
    setCopyNotice(`Materi "${m.title}" berhasil dihapus.`);
    await loadServerMaterials();
  };

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
      <Layout>
        <div className="space-y-6 pt-1">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Book className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Materi &amp; Jadwal Pembelajaran
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Mendukung materi panjang, dokumen PDF / Word / Excel / PowerPoint / Gambar, dan tautan YouTube. Tersimpan otomatis lintas role di browser ini.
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
                onClick={openCreateEditor}
                className="whitespace-nowrap flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                Buat Materi Baru
              </button>
            </div>
          </div>

          {/* Filter Kelas & Mata Pelajaran */}
          <div className="bg-[var(--pk-surface)] p-4 rounded-2xl border border-[var(--pk-border)] shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--pk-muted)] uppercase mr-1">
                Filter:
              </span>
              <select
                aria-label="Filter Kelas"
                value={filterClassGroup}
                onChange={(e) => setFilterClassGroup(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
              >
                <option value="Semua">Semua Kelas</option>
                {classDropdownOptions.map((cg) => (
                  <option key={cg} value={cg}>
                    {cg}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter Mata Pelajaran"
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
              >
                <option value="Semua">Semua Mapel</option>
                {subjectOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
              {(filterClassGroup !== "Semua" || filterSubject !== "Semua") && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterClassGroup("Semua");
                    setFilterSubject("Semua");
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-[var(--pk-primary)] hover:bg-[var(--pk-hover)] cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
            <span className="text-xs text-[var(--pk-muted)] font-semibold">
              Menampilkan {filteredMaterials.length} dari {materials.length} materi
            </span>
          </div>

          {copyNotice && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              {copyNotice}
            </div>
          )}

          <div className="space-y-4 pb-16">
            {isLoading ? (
              <div className="bg-[var(--pk-surface)] p-8 rounded-2xl border border-[var(--pk-border)] text-center text-sm text-[var(--pk-muted)]">
                Memuat materi pembelajaran terbaru dari database...
              </div>
            ) : filteredMaterials.length === 0 ? (
              <div className="bg-[var(--pk-surface)] p-8 rounded-2xl border border-[var(--pk-border)] text-center space-y-2">
                <p className="text-sm font-bold text-[var(--pk-text)]">
                  Belum ada materi untuk filter yang dipilih
                </p>
                <p className="text-xs text-[var(--pk-muted)]">
                  Ubah filter kelas/mata pelajaran atau klik &ldquo;Buat Materi Baru&rdquo; untuk menambahkan materi.
                </p>
              </div>
            ) : (
              filteredMaterials.map((m, idx) => (
              <div
                key={m.id}
                style={{ top: `${Math.min(idx, 4) * 6 + 68}px`, zIndex: idx + 1 }}
                className="sticky bg-[var(--pk-surface)] p-5 sm:p-6 rounded-3xl border border-[var(--pk-border)] shadow-md hover:shadow-xl transition-all duration-200 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                        {m.subject} • {m.classGroup}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)]">
                        Pertemuan #{m.meetingNo}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          m.status === "published"
                            ? "bg-emerald-500/15 text-emerald-600"
                            : m.status === "scheduled"
                            ? "bg-amber-500/15 text-amber-600"
                            : "bg-slate-500/15 text-[var(--pk-muted)]"
                        }`}
                      >
                        {m.status === "published"
                          ? "Diterbitkan"
                          : m.status === "scheduled"
                          ? "Terjadwal"
                          : "Draft"}
                      </span>
                    </div>
                    <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                      {m.title}
                    </h2>
                    <p className="text-xs font-semibold text-[var(--pk-muted)]">
                      {m.chapterTitle}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setCopySource(m);
                        setCopyTargets([]);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                      Salin ke Kelas
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditEditor(m)}
                      className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer flex items-center gap-1.5"
                    >
                      <FileEdit className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => cycleStatus(m.id)}
                      className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-primary)] hover:bg-[var(--pk-hover)] cursor-pointer flex items-center gap-1.5"
                    >
                      {m.status === "published" ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : m.status === "scheduled" ? (
                        <Clock className="w-3.5 h-3.5" />
                      ) : (
                        <FileEdit className="w-3.5 h-3.5" />
                      )}
                      Ubah Status
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMaterial(m)}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer flex items-center gap-1.5"
                      title="Hapus materi"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto pr-1">
                  <RichMaterialContent content={m.content} />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--pk-muted)]">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                    <Calendar className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                    Jadwal: {m.startAt.replace("T", " ")} – {m.endAt.slice(11)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    Rilis: {m.releaseAt.replace("T", " ")}
                  </span>
                  {m.attachments.map((att, idx) =>
                    att.type === "youtube" ? (
                      <a
                        key={att.id || idx}
                        href={att.urlOrName}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/10 text-red-500 font-bold hover:underline"
                      >
                        <Youtube className="w-3.5 h-3.5" />
                        {att.title}
                      </a>
                    ) : (
                      <span
                        key={att.id || idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-text)] font-semibold"
                      >
                        <AttachmentBadgeIcon type={att.type} />
                        <span>{att.title}</span>
                        {typeof att.insertAfterParagraph === "number" && (
                          <span className="text-[10px] text-[var(--pk-primary)] font-bold">
                            (
                            {att.insertAfterParagraph === 0
                              ? "Atas"
                              : `Paragraf ${att.insertAfterParagraph}`}
                            )
                          </span>
                        )}
                      </span>
                    )
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--pk-border)] space-y-2">
                  <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                    Acuan Tujuan Pembelajaran (Tertaut Otomatis dari BAB)
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {m.objectives.map((tp) => (
                      <div
                        key={tp.id}
                        className="p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] text-xs flex items-start gap-2"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-[var(--pk-primary)] text-white font-bold text-[10px] shrink-0">
                          TP {tp.sequence}
                        </span>
                        <span className="text-[var(--pk-text)]">{tp.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))
            )}
          </div>

          {copySource && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Salin Materi ke Kelas Lain"
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--pk-text)]">
                      Salin Materi ke Kelas Lain
                    </h3>
                    <p className="text-xs text-[var(--pk-muted)] mt-0.5 truncate max-w-xs">
                      {copySource.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCopySource(null)}
                    className="p-1.5 rounded-lg text-[var(--pk-muted)] hover:bg-[var(--pk-hover)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleCopyMaterial} className="space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--pk-muted)] uppercase">
                      Pilih Kelas Tujuan ({copyTargets.length} dipilih)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCopyTargets(
                          classDropdownOptions.filter((c) => c !== copySource.classGroup)
                        )
                      }
                      className="font-bold text-[var(--pk-primary)] hover:underline cursor-pointer"
                    >
                      Pilih Semua
                    </button>
                  </div>

                  <div className="max-h-52 overflow-y-auto rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] p-2.5 grid grid-cols-2 gap-2">
                    {classDropdownOptions
                      .filter((c) => c !== copySource.classGroup)
                      .map((cg) => {
                        const checked = copyTargets.includes(cg);
                        return (
                          <label
                            key={cg}
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                              checked
                                ? "border-[var(--pk-primary)] bg-[var(--pk-primary)]/10 text-[var(--pk-primary)]"
                                : "border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setCopyTargets((prev) =>
                                  prev.includes(cg)
                                    ? prev.filter((x) => x !== cg)
                                    : [...prev, cg]
                                )
                              }
                              className="accent-[var(--pk-primary)] rounded"
                            />
                            <span className="truncate">{cg}</span>
                          </label>
                        );
                      })}
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCopySource(null)}
                      className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isCopying || copyTargets.length === 0}
                      className="px-5 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isCopying ? "Menyalin..." : "Salin Materi"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {showEditor && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingId ? "Edit Materi & Jadwal Pembelajaran" : "Editor Materi & Jadwal Pembelajaran"}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-5xl w-full p-6 md:p-8 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-[var(--pk-border)] pb-4">
                  <div>
                    <h3 className="text-xl font-bold text-[var(--pk-text)]">
                      {editingId
                        ? "Edit Materi & Jadwal Pembelajaran"
                        : "Editor Materi & Jadwal Pembelajaran"}
                    </h3>
                    <p className="text-xs text-[var(--pk-muted)] mt-1">
                      Mendukung isi materi panjang, dokumen PDF / Word / Excel / PowerPoint / Gambar, dan tautan video YouTube.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEditor(false)}
                    aria-label="Tutup editor materi"
                    className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] hover:text-[var(--pk-text)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleCreate} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Pilih BAB
                      </label>
                      <select
                        value={chapterId}
                        onChange={(e) => setChapterId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                      >
                        {chapterOptions.length === 0 ? (
                          <option value="">Belum ada BAB (buat di menu BAB &amp; TP)</option>
                        ) : (
                          chapterOptions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.subject} — {c.title}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Kelas Tujuan
                      </label>
                      <ScrollSelect
                        value={classGroup}
                        onChange={setClassGroup}
                        placeholder="Pilih Kelas Tujuan"
                        options={classDropdownOptions.map((cg) => ({ value: cg, label: cg }))}
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-1.5">
                    <p className="text-[11px] font-bold text-[var(--pk-primary)] uppercase">
                      TP dari BAB ini (otomatis ditautkan):
                    </p>
                    {selectedChapter && selectedChapter.objectives.length > 0 ? (
                      selectedChapter.objectives.map((tp) => (
                        <p key={tp.id} className="text-xs text-[var(--pk-text)]">
                          • <strong>TP {tp.sequence}:</strong> {tp.description}
                        </p>
                      ))
                    ) : (
                      <p className="text-xs text-[var(--pk-muted)]">
                        Pilih BAB yang memiliki Tujuan Pembelajaran.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Judul Materi
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Contoh: Aplikasi Turunan Fungsi Aljabar"
                      className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[var(--pk-muted)] uppercase">
                        Isi / Penjelasan Materi ({content.length} karakter)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { label: "Subjudul", prefix: "## ", suffix: "", title: "Tambah Subjudul" },
                          { label: "B", prefix: "**", suffix: "**", title: "Tebal (Bold)", cls: "font-extrabold" },
                          { label: "U", prefix: "__", suffix: "__", title: "Garis Bawah (Underline)", cls: "underline font-bold" },
                          { label: "I", prefix: "*", suffix: "*", title: "Miring (Italic)", cls: "italic font-serif font-bold" },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            title={btn.title}
                            onClick={() => {
                              const el = contentRef.current;
                              if (!el) return;
                              const start = el.selectionStart ?? content.length;
                              const end = el.selectionEnd ?? content.length;
                              const selected = content.slice(start, end) || "Teks Subjudul";
                              const next =
                                content.slice(0, start) +
                                btn.prefix +
                                selected +
                                btn.suffix +
                                content.slice(end);
                              setContent(next);
                            }}
                            className={`px-2.5 py-1 rounded-lg bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] text-xs text-[var(--pk-text)] cursor-pointer ${btn.cls || "font-bold"}`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      ref={contentRef}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      rows={10}
                      placeholder="Tulis materi pembelajaran lengkap, contoh soal, rumus, langkah belajar, dan instruksi untuk murid..."
                      className="w-full px-4 py-3 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm leading-relaxed resize-y min-h-[220px]"
                      required
                    />
                  </div>

                  <div className="p-4 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[var(--pk-text)] uppercase">
                          Lampiran Materi ({attachments.length} / 15)
                        </p>
                        <p className="text-[11px] text-[var(--pk-muted)]">
                          Mendukung banyak berkas: PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint (.ppt/.pptx), Gambar (PNG/JPG/WEBP), serta tautan YouTube.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer hover:bg-[var(--pk-primary-hover)] transition-colors shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Tambah Berkas / Gambar</span>
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,image/png,image/jpeg,image/webp"
                          onChange={handleFilesSelect}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={youtubeTitle}
                        onChange={(e) => setYoutubeTitle(e.target.value)}
                        placeholder="Judul video (opsional)"
                        className="md:col-span-4 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)] text-xs"
                      />
                      <input
                        type="url"
                        value={youtubeInput}
                        onChange={(e) => setYoutubeInput(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className="md:col-span-6 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] text-[var(--pk-text)] text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddYoutube}
                        className="md:col-span-2 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-surface)] hover:border-[var(--pk-primary)] text-xs font-bold text-[var(--pk-text)] cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Youtube className="w-3.5 h-3.5 text-red-500" />
                        Tambah
                      </button>
                    </div>

                    {attachments.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] text-[var(--pk-muted)]">
                          Atur posisi masing-masing dokumen/gambar/video agar tampil langsung setelah paragraf tertentu atau di akhir materi:
                        </p>
                        {attachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--pk-surface)] border border-[var(--pk-border)] text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <AttachmentBadgeIcon type={att.type} />
                              <span className="font-semibold text-[var(--pk-text)] truncate">
                                {att.title}
                              </span>
                              {att.fileSizeBytes && (
                                <span className="text-[11px] text-[var(--pk-muted)] shrink-0">
                                  ({formatFileSize(att.fileSizeBytes)})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                aria-label={`Posisi ${att.title}`}
                                value={
                                  typeof att.insertAfterParagraph === "number"
                                    ? String(att.insertAfterParagraph)
                                    : ""
                                }
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateAttachmentPosition(
                                    att.id,
                                    val === "" ? null : Number(val)
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-[11px] font-semibold max-w-[230px]"
                              >
                                <option value="">Di akhir materi (Bawah)</option>
                                <option value="0">Sebelum Paragraf 1 (Paling Atas)</option>
                                {contentParagraphs.map((p, idx) => (
                                  <option key={idx + 1} value={String(idx + 1)}>
                                    {`Setelah Paragraf ${idx + 1}: ${p.slice(0, 28)}${
                                      p.length > 28 ? "..." : ""
                                    }`}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => removeAttachment(att.id)}
                                aria-label={`Hapus ${att.title}`}
                                className="p-1 text-[var(--pk-muted)] hover:text-red-500 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Pertemuan Ke-
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={meetingNo}
                        onChange={(e) => setMeetingNo(Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Mulai
                      </label>
                      <input
                        type="datetime-local"
                        value={startAt}
                        onChange={(e) => setStartAt(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Selesai
                      </label>
                      <input
                        type="datetime-local"
                        value={endAt}
                        onChange={(e) => setEndAt(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Waktu Rilis
                      </label>
                      <input
                        type="datetime-local"
                        value={releaseAt}
                        onChange={(e) => setReleaseAt(e.target.value)}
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
                        onChange={(e) => setStatus(e.target.value as MaterialStatus)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                      >
                        <option value="draft">Draft</option>
                        <option value="scheduled">Terjadwal</option>
                        <option value="published">Diterbitkan</option>
                      </select>
                    </div>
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
                      onClick={() => setShowEditor(false)}
                      className="px-4 py-2.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      {editingId ? "Simpan Perubahan" : "Simpan Materi"}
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
