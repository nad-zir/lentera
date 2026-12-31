"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  MEETING_STATUS_LABELS,
  PLATFORM_LABELS,
  TARGET_TYPE_LABELS,
  validateMeetingPayload,
  type MeetingPlatform,
  type MeetingStatus,
  type MeetingTargetType,
} from "@/lib/validation/meetings";
import { CLASS_GROUPS } from "@/lib/storage/materials-store";
import {
  loadSharedMeetings,
  saveSharedMeetings,
  type MeetingRecord,
} from "@/lib/storage/meetings-store";
import {
  Video,
  Plus,
  Calendar,
  MapPin,
  ExternalLink,
  Users,
  Clock,
  AlertCircle,
  X,
  Edit3,
} from "lucide-react";

interface MeetingsManagerProps {
  role: UserRole;
  canCreate: boolean;
}

const TEACHER_OPTIONS = [
  "Drs. H. Ahmad Fauzi",
  "Siti Aminah, M.Pd.",
  "Dra. Nur Indah",
];

const STUDENT_OPTIONS = [
  "Budi Santoso",
  "Siti Aminah (Siswa)",
  "Andi Wijaya",
];

const STUDENT_CLASS_GROUP = "Paket C - IPS 1";
const STUDENT_DEFAULT_NAME = "Budi Santoso";

export function MeetingsManager({ role, canCreate }: MeetingsManagerProps) {
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeName, setActiveName] = useState("Pengguna");

  // Form states
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [platform, setPlatform] = useState<MeetingPlatform>("zoom");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [location, setLocation] = useState("");
  const [startAt, setStartAt] = useState("2027-01-10T09:00");
  const [endAt, setEndAt] = useState("2027-01-10T10:30");
  const [targetType, setTargetType] = useState<MeetingTargetType>("class_group");
  const [targetValue, setTargetValue] = useState(CLASS_GROUPS[0] || "");
  const [status, setStatus] = useState<MeetingStatus>("scheduled");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setMeetings(loadSharedMeetings());
    try {
      const storedName = localStorage.getItem("user-name");
      if (storedName) setActiveName(storedName);
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setFormError(null);
    setTitle("");
    setDescription("");
    setPlatform("zoom");
    setMeetingUrl("");
    setLocation("");
    setStartAt("2027-01-10T09:00");
    setEndAt("2027-01-10T10:30");
    setTargetType("class_group");
    setTargetValue(CLASS_GROUPS[0] || "");
    setStatus("scheduled");
    setShowModal(true);
  };

  const openEditModal = (m: MeetingRecord) => {
    setEditingId(m.id);
    setFormError(null);
    setTitle(m.title);
    setDescription(m.description);
    setPlatform(m.platform);
    setMeetingUrl(m.meetingUrl);
    setLocation(m.location);
    setStartAt(m.startAt);
    setEndAt(m.endAt);
    setTargetType(m.targetType);
    setTargetValue(m.targetValue);
    setStatus(m.status);
    setShowModal(true);
  };

  const handleTargetTypeChange = (nextType: MeetingTargetType) => {
    setTargetType(nextType);
    if (nextType === "all_users") setTargetValue("Semua Guru & Siswa");
    else if (nextType === "class_group") setTargetValue(CLASS_GROUPS[0] || "");
    else if (nextType === "specific_teacher") setTargetValue(TEACHER_OPTIONS[0]);
    else setTargetValue(STUDENT_OPTIONS[0]);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateMeetingPayload({
      title,
      description,
      platform,
      meetingUrl,
      location,
      startAt,
      endAt,
      timezone: "Asia/Jakarta",
      targetType,
      targetValue,
      status,
    });

    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    const record: MeetingRecord = {
      id: editingId || `mtg-${Date.now()}`,
      creatorName: activeName,
      creatorRole: role === "admin" ? "admin" : "teacher",
      ...validation.data,
    };

    const updated = editingId
      ? meetings.map((m) => (m.id === editingId ? record : m))
      : [record, ...meetings];

    setMeetings(updated);
    saveSharedMeetings(updated);
    setShowModal(false);
    setEditingId(null);
  };

  const cycleStatus = (id: string) => {
    const order: MeetingStatus[] = ["scheduled", "live", "completed", "cancelled"];
    const updated = meetings.map((m) => {
      if (m.id !== id) return m;
      const next = order[(order.indexOf(m.status) + 1) % order.length];
      return { ...m, status: next };
    });
    setMeetings(updated);
    saveSharedMeetings(updated);
  };

  const visibleMeetings = meetings.filter((m) => {
    if (role === "admin" || role === "teacher") return true;
    if (m.status === "cancelled") return false;
    if (m.targetType === "all_users") return true;
    if (m.targetType === "class_group") return m.targetValue === STUDENT_CLASS_GROUP;
    if (m.targetType === "specific_student") {
      return (
        m.targetValue === activeName ||
        m.targetValue === STUDENT_DEFAULT_NAME
      );
    }
    return false;
  });

  return (
    <RoleGuard allowedRoles={role === "admin" ? ["admin", "principal"] : [role]}>
      <Layout>
        <div className="space-y-6">
          {/* Header */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Video className="w-6 h-6 text-[var(--pk-primary)]" />
                Jadwal Pertemuan &amp; Sesi Belajar
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Zona waktu standar <strong>Asia/Jakarta (WIB)</strong> • Mendukung Tatap Muka, Zoom, Google Meet, dan tautan manual.
              </p>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="flex items-center justify-center gap-2 px-4 py-2.5 pk-gradient-bg hover:opacity-95 text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Buat Pertemuan
              </button>
            )}
          </div>

          {/* Daftar Pertemuan */}
          <div className="space-y-4">
            {visibleMeetings.length === 0 ? (
              <div className="bg-[var(--pk-surface)] p-8 rounded-2xl border border-[var(--pk-border)] text-center text-sm text-[var(--pk-muted)]">
                Belum ada jadwal pertemuan untuk Anda.
              </div>
            ) : (
              visibleMeetings.map((m) => (
                <div
                  key={m.id}
                  className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                          {PLATFORM_LABELS[m.platform]}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)]">
                          <Users className="w-3 h-3" />
                          {TARGET_TYPE_LABELS[m.targetType]}
                          {m.targetType !== "all_users" ? `: ${m.targetValue}` : ""}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            m.status === "live"
                              ? "bg-emerald-500/15 text-emerald-600 animate-pulse"
                              : m.status === "scheduled"
                              ? "bg-amber-500/15 text-amber-600"
                              : m.status === "cancelled"
                              ? "bg-red-500/15 text-red-600"
                              : "bg-slate-500/15 text-[var(--pk-muted)]"
                          }`}
                        >
                          {MEETING_STATUS_LABELS[m.status]}
                        </span>
                      </div>

                      <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                        {m.title}
                      </h2>
                      {m.description && (
                        <p className="text-xs text-[var(--pk-muted)] max-w-3xl leading-relaxed">
                          {m.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {m.platform !== "offline" && m.meetingUrl && m.status !== "cancelled" && (
                        <a
                          href={m.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl pk-gradient-bg text-white text-xs font-bold shadow-sm hover:opacity-95"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Gabung Pertemuan
                        </a>
                      )}
                      {canCreate && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            className="px-3 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer flex items-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => cycleStatus(m.id)}
                            className="px-3 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-primary)] hover:bg-[var(--pk-hover)] cursor-pointer flex items-center gap-1.5"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Ubah Status
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--pk-border)] flex flex-wrap items-center gap-3 text-xs text-[var(--pk-muted)]">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                      <Calendar className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                      {m.startAt.replace("T", " ")} – {m.endAt.slice(11)} WIB ({m.timezone})
                    </span>
                    {m.platform === "offline" && m.location && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] font-semibold text-[var(--pk-text)]">
                        <MapPin className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                        {m.location}
                      </span>
                    )}
                    <span className="text-xs">Penyelenggara: {m.creatorName}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Modal Buat / Edit Pertemuan */}
          {canCreate && showModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingId ? "Edit Jadwal Pertemuan" : "Buat Pertemuan Baru"}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-2xl w-full p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-[var(--pk-border)] pb-3">
                  <div>
                    <h3 className="text-xl font-bold text-[var(--pk-text)]">
                      {editingId ? "Edit Jadwal Pertemuan" : "Buat Pertemuan Baru"}
                    </h3>
                    <p className="text-xs text-[var(--pk-muted)] mt-1">
                      Zona waktu otomatis menggunakan Asia/Jakarta (WIB).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    aria-label="Tutup modal pertemuan"
                    className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSave} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Judul Pertemuan
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Contoh: Pembahasan Modul Turunan Fungsi"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Deskripsi / Agenda
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Catatan persiapan untuk peserta..."
                      className="w-full px-3.5 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Platform
                      </label>
                      <select
                        value={platform}
                        onChange={(e) => setPlatform(e.target.value as MeetingPlatform)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                      >
                        {(Object.keys(PLATFORM_LABELS) as MeetingPlatform[]).map((p) => (
                          <option key={p} value={p}>
                            {PLATFORM_LABELS[p]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as MeetingStatus)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                      >
                        {(Object.keys(MEETING_STATUS_LABELS) as MeetingStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {MEETING_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {platform === "offline" ? (
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Lokasi Tatap Muka
                      </label>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Contoh: Ruang Kelas 2A PKBM"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        required
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        URL Pertemuan (HTTPS)
                      </label>
                      <input
                        type="url"
                        value={meetingUrl}
                        onChange={(e) => setMeetingUrl(e.target.value)}
                        placeholder={
                          platform === "zoom"
                            ? "https://us02web.zoom.us/j/..."
                            : platform === "google_meet"
                            ? "https://meet.google.com/xxx-xxxx-xxx"
                            : "https://..."
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        required
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Target Peserta
                      </label>
                      <select
                        value={targetType}
                        onChange={(e) =>
                          handleTargetTypeChange(e.target.value as MeetingTargetType)
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                      >
                        {(Object.keys(TARGET_TYPE_LABELS) as MeetingTargetType[]).map(
                          (t) => (
                            <option key={t} value={t}>
                              {TARGET_TYPE_LABELS[t]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    {targetType !== "all_users" && (
                      <div>
                        <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                          Detail Target
                        </label>
                        <select
                          value={targetValue}
                          onChange={(e) => setTargetValue(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                        >
                          {(targetType === "class_group"
                            ? CLASS_GROUPS
                            : targetType === "specific_teacher"
                            ? TEACHER_OPTIONS
                            : STUDENT_OPTIONS
                          ).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Waktu Mulai (WIB)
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
                        Waktu Selesai (WIB)
                      </label>
                      <input
                        type="datetime-local"
                        value={endAt}
                        onChange={(e) => setEndAt(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        required
                      />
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
                      onClick={() => setShowModal(false)}
                      className="px-4 py-2.5 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl pk-gradient-bg text-white text-xs font-bold cursor-pointer"
                    >
                      {editingId ? "Simpan Perubahan" : "Simpan Pertemuan"}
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
