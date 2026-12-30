"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  isMaterialVisibleToStudent,
  getYoutubeEmbedUrl,
  splitMaterialParagraphs,
  type MaterialAttachmentInput,
} from "@/lib/validation/materials";
import {
  loadSharedMaterials,
  type MaterialRecord,
} from "@/lib/storage/materials-store";
import {
  LayoutDashboard,
  BookOpen,
  UserCheck,
  Calendar,
  FileText,
  FileSpreadsheet,
  Presentation,
  Image as ImageIcon,
  Youtube,
  Target,
  ArrowLeft,
  Download,
  ExternalLink,
  ChevronRight,
  Lock,
} from "lucide-react";

const STUDENT_ROLES: UserRole[] = ["student"];
const STUDENT_CLASS_GROUP = "Paket C - IPS 1";

const MY_SUBJECTS = [
  { id: "s1", name: "Matematika", teacher: "Drs. H. Ahmad Fauzi", progress: 80 },
  { id: "s2", name: "Bahasa Indonesia", teacher: "Siti Aminah, M.Pd.", progress: 65 },
  { id: "s3", name: "Ilmu Pengetahuan Sosial", teacher: "Dra. Nur Indah", progress: 100 },
];

function getAttachmentTypeLabel(type: MaterialAttachmentInput["type"]): string {
  if (type === "pdf") return "Dokumen PDF";
  if (type === "word") return "Dokumen Word";
  if (type === "excel") return "Dokumen Excel";
  if (type === "powerpoint") return "Presentasi PowerPoint";
  if (type === "image") return "Gambar";
  return "Video YouTube";
}

function AttachmentIcon({ type }: { type: MaterialAttachmentInput["type"] }) {
  if (type === "pdf") return <FileText className="w-5 h-5 text-red-500 shrink-0" />;
  if (type === "word") return <FileText className="w-5 h-5 text-blue-600 shrink-0" />;
  if (type === "excel") return <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />;
  if (type === "powerpoint") return <Presentation className="w-5 h-5 text-orange-500 shrink-0" />;
  if (type === "image") return <ImageIcon className="w-5 h-5 text-purple-500 shrink-0" />;
  return <Youtube className="w-5 h-5 text-red-500 shrink-0" />;
}

function PdfDocumentPreview({
  dataUrl,
  title,
}: {
  dataUrl: string;
  title: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;
    try {
      const parts = dataUrl.split(",");
      if (parts.length === 2) {
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : "application/pdf";
        const binary = atob(parts[1]);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mime });
        activeUrl = URL.createObjectURL(blob);
        setBlobUrl(activeUrl);
      }
    } catch {
      setBlobUrl(null);
    }

    return () => {
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [dataUrl]);

  const previewSrc = blobUrl
    ? `${blobUrl}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`
    : `${dataUrl}#toolbar=0&navpanes=0&view=FitH`;

  return (
    <div className="h-[520px] w-full bg-white">
      <iframe
        src={previewSrc}
        title={`Pratinjau ${title}`}
        className="w-full h-full border-0 bg-white"
      />
    </div>
  );
}

function AttachmentPreviewCard({ att }: { att: MaterialAttachmentInput }) {
  const embedUrl =
    att.type === "youtube" ? getYoutubeEmbedUrl(att.urlOrName) : null;

  return (
    <div className="rounded-2xl border border-[var(--pk-border)] bg-[var(--pk-background)] overflow-hidden my-3">
      <div className="p-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--pk-border)] bg-[var(--pk-surface)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <AttachmentIcon type={att.type} />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--pk-text)] truncate">
              {att.title}
            </p>
            <p className="text-[11px] text-[var(--pk-muted)]">
              {getAttachmentTypeLabel(att.type)}
            </p>
          </div>
        </div>

        {att.type === "youtube" ? (
          <a
            href={att.urlOrName}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/10 text-red-500 text-xs font-bold hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Buka di YouTube
          </a>
        ) : att.previewDataUrl ? (
          <a
            href={att.previewDataUrl}
            download={att.urlOrName}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Berkas
          </a>
        ) : null}
      </div>

      {att.type === "youtube" && embedUrl && (
        <div className="aspect-video w-full bg-black">
          <iframe
            src={embedUrl}
            title={att.title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}

      {att.type === "image" && att.previewDataUrl && (
        <div className="p-4 flex justify-center bg-[var(--pk-surface)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={att.previewDataUrl}
            alt={att.title}
            className="max-h-[420px] rounded-xl object-contain"
          />
        </div>
      )}

      {att.type === "pdf" && att.previewDataUrl && (
        <PdfDocumentPreview dataUrl={att.previewDataUrl} title={att.title} />
      )}

      {(att.type === "word" ||
        att.type === "excel" ||
        att.type === "powerpoint" ||
        ((att.type === "pdf" || att.type === "image") && !att.previewDataUrl)) && (
        <div className="p-5 text-center space-y-2 bg-[var(--pk-surface)]">
          <div className="flex justify-center">
            <AttachmentIcon type={att.type} />
          </div>
          <p className="text-xs font-semibold text-[var(--pk-text)]">
            {att.title}
          </p>
          <p className="text-[11px] text-[var(--pk-muted)] max-w-md mx-auto">
            {att.previewDataUrl
              ? `Berkas ${getAttachmentTypeLabel(
                  att.type
                )} siap diunduh menggunakan tombol "Unduh Berkas" di atas.`
              : `Pratinjau langsung berkas Office/besar akan aktif penuh setelah penyimpanan Cloudflare R2 (Milestone 10) dihubungkan.`}
          </p>
        </div>
      )}
    </div>
  );
}

export default function StudentClassesPage() {
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>("Semua");
  const [activeMaterial, setActiveMaterial] = useState<MaterialRecord | null>(null);

  useEffect(() => {
    setMaterials(loadSharedMaterials());
  }, []);

  const accessibleMaterials = materials.filter(
    (m) =>
      m.classGroup === STUDENT_CLASS_GROUP &&
      isMaterialVisibleToStudent(m.status, m.releaseAt)
  );

  const filteredMaterials = accessibleMaterials.filter(
    (m) => selectedSubject === "Semua" || m.subject === selectedSubject
  );

  return (
    <RoleGuard allowedRoles={STUDENT_ROLES}>
      <Layout>
        <div className="space-y-6">
          {/* Header Kelas Saya */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <LayoutDashboard className="w-6 h-6 text-[var(--pk-primary)]" />
                Kelas Saya — {STUDENT_CLASS_GROUP}
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[var(--pk-primary)]" />
                Wali Kelas: Dra. Hj. Nurul Hidayah
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] text-xs font-semibold text-[var(--pk-muted)]">
              <Lock className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
              Materi terbit untuk kelas Anda
            </div>
          </div>

          {/* Tampilan Detail & Preview Materi saat Judul Dipilih */}
          {activeMaterial ? (
            <div className="bg-[var(--pk-surface)] p-6 md:p-8 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-6">
              <button
                type="button"
                onClick={() => setActiveMaterial(null)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Daftar Materi Kelas
              </button>

              <div className="space-y-2 border-b border-[var(--pk-border)] pb-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                    {activeMaterial.subject}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)]">
                    Pertemuan #{activeMaterial.meetingNo}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--pk-muted)]">
                    <Calendar className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                    {activeMaterial.startAt.replace("T", " ")} – {activeMaterial.endAt.slice(11)}
                  </span>
                </div>
                <h2 className="text-2xl font-display font-extrabold text-[var(--pk-text)]">
                  {activeMaterial.title}
                </h2>
                <p className="text-xs font-semibold text-[var(--pk-muted)]">
                  {activeMaterial.chapterTitle}
                </p>
              </div>

              {/* Tujuan Pembelajaran BAB */}
              {activeMaterial.objectives.length > 0 && (
                <div className="p-4 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-2">
                  <p className="text-[11px] font-bold text-[var(--pk-primary)] uppercase flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5" />
                    Tujuan Pembelajaran
                  </p>
                  {activeMaterial.objectives.map((tp) => (
                    <p key={tp.sequence} className="text-xs text-[var(--pk-text)]">
                      <strong>TP {tp.sequence}:</strong> {tp.description}
                    </p>
                  ))}
                </div>
              )}

              {/* Keseluruhan Isi Materi dengan Posisi Dokumen Kustom per Paragraf */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                  Isi Materi Pembelajaran
                </h3>
                {(() => {
                  const paragraphs = splitMaterialParagraphs(activeMaterial.content);
                  const topAttachments = activeMaterial.attachments.filter(
                    (att) => att.insertAfterParagraph === 0
                  );
                  const bottomAttachments = activeMaterial.attachments.filter(
                    (att) =>
                      typeof att.insertAfterParagraph !== "number" ||
                      att.insertAfterParagraph < 0 ||
                      att.insertAfterParagraph > paragraphs.length
                  );

                  return (
                    <div className="space-y-4">
                      {topAttachments.map((att, idx) => (
                        <AttachmentPreviewCard key={att.id || `top-${idx}`} att={att} />
                      ))}

                      <div className="p-5 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-4">
                        {paragraphs.length === 0 ? (
                          <p className="text-sm text-[var(--pk-text)] leading-relaxed whitespace-pre-line">
                            {activeMaterial.content}
                          </p>
                        ) : (
                          paragraphs.map((para, idx) => {
                            const paraNumber = idx + 1;
                            const inlineAttachments =
                              activeMaterial.attachments.filter(
                                (att) => att.insertAfterParagraph === paraNumber
                              );

                            return (
                              <div key={paraNumber} className="space-y-3">
                                <p className="text-sm text-[var(--pk-text)] leading-relaxed whitespace-pre-line">
                                  {para}
                                </p>
                                {inlineAttachments.map((att, aIdx) => (
                                  <AttachmentPreviewCard
                                    key={att.id || `p-${paraNumber}-${aIdx}`}
                                    att={att}
                                  />
                                ))}
                              </div>
                            );
                          })
                        )}
                      </div>

                      {bottomAttachments.length > 0 && (
                        <div className="space-y-3 pt-2">
                          <h3 className="text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                            Lampiran Dokumen, Gambar &amp; Video ({bottomAttachments.length})
                          </h3>
                          {bottomAttachments.map((att, idx) => (
                            <AttachmentPreviewCard
                              key={att.id || `bottom-${idx}`}
                              att={att}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          ) : (
            <>
              {/* Filter & Daftar Judul Materi (langsung tampil di atas agar tidak perlu scroll) */}
              <div className="bg-[var(--pk-surface)] p-5 md:p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-[var(--pk-primary)]" />
                      Daftar Materi Pembelajaran
                    </h2>
                    <p className="text-xs text-[var(--pk-muted)]">
                      Klik judul materi untuk membaca keseluruhan isi serta membuka preview dokumen &amp; video.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {["Semua", ...MY_SUBJECTS.map((s) => s.name)].map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setSelectedSubject(sub)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          selectedSubject === sub
                            ? "bg-[var(--pk-primary)] text-white"
                            : "bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)] hover:border-[var(--pk-primary)]/50"
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredMaterials.length === 0 ? (
                  <div className="py-8 px-4 text-center rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-1">
                    <p className="text-sm font-bold text-[var(--pk-text)]">
                      Belum ada materi terbit untuk {selectedSubject === "Semua" ? "kelas ini" : `mata pelajaran ${selectedSubject}`}
                    </p>
                    <p className="text-xs text-[var(--pk-muted)]">
                      Materi akan muncul otomatis setelah diterbitkan oleh tutor.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredMaterials.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActiveMaterial(m)}
                        className="w-full text-left p-4 rounded-2xl border border-[var(--pk-border)] bg-[var(--pk-background)] hover:border-[var(--pk-primary)] transition-all flex items-center justify-between gap-4 group cursor-pointer"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                              {m.subject}
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--pk-muted)]">
                              Pertemuan #{m.meetingNo} • {m.chapterTitle}
                            </span>
                          </div>
                          <h3 className="text-base font-display font-bold text-[var(--pk-text)] group-hover:text-[var(--pk-primary)] transition-colors truncate">
                            {m.title}
                          </h3>
                          <p className="text-xs text-[var(--pk-muted)]">
                            {m.attachments.length} lampiran dokumen/video • Klik untuk membuka
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--pk-muted)] group-hover:text-[var(--pk-primary)] group-hover:translate-x-1 transition-all shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Ringkasan Mata Pelajaran Kelas (kompak di bawah daftar materi) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {MY_SUBJECTS.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubject(sub.name)}
                    className={`text-left bg-[var(--pk-surface)] p-4 rounded-2xl border transition-all shadow-sm space-y-2.5 cursor-pointer ${
                      selectedSubject === sub.name
                        ? "border-[var(--pk-primary)] ring-2 ring-[var(--pk-primary)]/20"
                        : "border-[var(--pk-border)] hover:border-[var(--pk-primary)]/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-display font-bold text-[var(--pk-text)]">
                          {sub.name}
                        </h3>
                        <p className="text-xs text-[var(--pk-muted)] mt-0.5">
                          Tutor: {sub.teacher}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-[var(--pk-primary)] shrink-0">
                        {sub.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--pk-border)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--pk-primary)] rounded-full"
                        style={{ width: `${sub.progress}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </Layout>
    </RoleGuard>
  );
}
