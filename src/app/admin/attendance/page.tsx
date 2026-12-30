"use client";

import { useState, useEffect, useCallback } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  saveTeacherAttendance,
  type TeacherAttendanceRecord,
} from "@/lib/storage/attendance-store";
import {
  Camera,
  MapPin,
  ExternalLink,
  Eye,
  X,
  RefreshCw,
  Download,
} from "lucide-react";

const MONITOR_ROLES: UserRole[] = ["admin", "principal"];

export default function AdminTeacherAttendancePage() {
  const [records, setRecords] = useState<TeacherAttendanceRecord[]>([]);
  const [filterType, setFilterType] = useState<string>("Semua");
  const [filterTeacher, setFilterTeacher] = useState<string>("Semua");
  const [filterDate, setFilterDate] = useState<string>("");
  const [previewRecord, setPreviewRecord] =
    useState<TeacherAttendanceRecord | null>(null);

  const syncAttendance = useCallback(async () => {
    try {
      const client = getSupabaseBrowserClient();
      if (!client) return;
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;

      const res = await fetch("/api/teacher/attendance", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          records?: TeacherAttendanceRecord[];
        };
        if (Array.isArray(json.records)) {
          setRecords(json.records);
          saveTeacherAttendance(json.records);
        }
      }
    } catch {
      // Abaikan bila gagal memuat
    }
  }, []);

  useEffect(() => {
    syncAttendance();
    window.addEventListener("storage", syncAttendance);
    return () => window.removeEventListener("storage", syncAttendance);
  }, [syncAttendance]);

  const teacherOptions = Array.from(new Set(records.map((r) => r.teacherName)));

  const filtered = records.filter((r) => {
    const matchType = filterType === "Semua" || r.attendanceType === filterType;
    const matchTeacher =
      filterTeacher === "Semua" || r.teacherName === filterTeacher;
    const matchDate = !filterDate || r.recordedAt.startsWith(filterDate);
    return matchType && matchTeacher && matchDate;
  });

  const handleExportExcel = () => {
    const esc = (v: string | number) =>
      String(v)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // Kelompokkan per (Nama Guru + Tanggal) agar menampilkan Jam Berangkat & Jam Pulang
    const grouped = new Map<
      string,
      {
        teacherName: string;
        date: string;
        checkInTime: string;
        checkOutTime: string;
        coords: string;
        notes: string[];
      }
    >();

    for (const rec of filtered) {
      const [datePart, timePart = ""] = rec.recordedAt.split("T");
      const key = `${rec.teacherName}__${datePart}`;
      const existing = grouped.get(key) ?? {
        teacherName: rec.teacherName,
        date: datePart,
        checkInTime: "-",
        checkOutTime: "-",
        coords: `${rec.latitude}, ${rec.longitude}`,
        notes: [],
      };

      if (rec.attendanceType === "check_in") {
        if (existing.checkInTime === "-" || timePart < existing.checkInTime) {
          existing.checkInTime = timePart;
        }
      } else {
        if (existing.checkOutTime === "-" || timePart > existing.checkOutTime) {
          existing.checkOutTime = timePart;
        }
      }
      if (rec.notes?.trim() && !existing.notes.includes(rec.notes.trim())) {
        existing.notes.push(rec.notes.trim());
      }
      grouped.set(key, existing);
    }

    const rowsHtml = Array.from(grouped.values())
      .map(
        (row, idx) => `<tr>
          <td>${idx + 1}</td>
          <td>${esc(row.teacherName)}</td>
          <td>${esc(row.date)}</td>
          <td>${esc(row.checkInTime)}</td>
          <td>${esc(row.checkOutTime)}</td>
          <td>${esc(row.coords)}</td>
          <td>${esc(row.notes.join("; ") || "-")}</td>
        </tr>`
      )
      .join("");

    const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1" cellspacing="0" cellpadding="6">
    <thead>
      <tr style="background:#065f46;color:#ffffff;font-weight:bold;">
        <th>No</th>
        <th>Nama Guru</th>
        <th>Tanggal</th>
        <th>Jam Berangkat</th>
        <th>Jam Pulang</th>
        <th>Koordinat GPS</th>
        <th>Catatan</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

    const blob = new Blob([excelHtml], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rekap-presensi-guru${filterDate ? `-${filterDate}` : ""}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <RoleGuard allowedRoles={MONITOR_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Camera className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Rekap Presensi Guru (Selfie &amp; GPS)
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Rekap kehadiran guru berdasarkan tanggal dan nama lengkap beserta foto selfie (klik untuk memperbesar) dan titik koordinat GPS.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={syncAttendance}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor Excel (.xls)
              </button>
            </div>
          </div>

          {/* Filter Tanggal, Nama Guru, dan Jenis */}
          <div className="bg-[var(--pk-surface)] p-4 rounded-2xl border border-[var(--pk-border)] shadow-sm flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="att-filter-teacher"
                  className="block text-[11px] font-bold text-[var(--pk-muted)] uppercase mb-1"
                >
                  Nama Guru
                </label>
                <select
                  id="att-filter-teacher"
                  value={filterTeacher}
                  onChange={(e) => setFilterTeacher(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                >
                  <option value="Semua">Semua Guru</option>
                  {teacherOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="att-filter-date"
                  className="block text-[11px] font-bold text-[var(--pk-muted)] uppercase mb-1"
                >
                  Tanggal
                </label>
                <input
                  id="att-filter-date"
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                />
              </div>

              {(filterTeacher !== "Semua" || filterDate || filterType !== "Semua") && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterTeacher("Semua");
                    setFilterDate("");
                    setFilterType("Semua");
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-[var(--pk-primary)] hover:bg-[var(--pk-hover)] cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "Semua", label: "Semua" },
                { id: "check_in", label: "Masuk" },
                { id: "check_out", label: "Pulang" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterType(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    filterType === opt.id
                      ? "bg-[var(--pk-primary)] text-white"
                      : "bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[var(--pk-surface)] rounded-2xl border border-[var(--pk-border)] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                    <th className="p-4">Foto Selfie</th>
                    <th className="p-4">Nama Guru</th>
                    <th className="p-4">Jenis</th>
                    <th className="p-4">Waktu</th>
                    <th className="p-4">Koordinat GPS</th>
                    <th className="p-4 pr-6">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pk-border)] text-sm">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-8 text-center text-xs text-[var(--pk-muted)]"
                      >
                        Tidak ada data presensi untuk filter tanggal/nama yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[var(--pk-hover)] transition-colors">
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => setPreviewRecord(rec)}
                            title="Klik untuk memperbesar foto selfie"
                            className="group relative w-14 h-14 rounded-xl overflow-hidden border border-[var(--pk-border)] bg-[var(--pk-background)] flex items-center justify-center cursor-pointer"
                          >
                            {rec.selfieDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={rec.selfieDataUrl}
                                alt={`Selfie ${rec.teacherName}`}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Camera className="w-5 h-5 text-[var(--pk-muted)]" />
                            )}
                            <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <Eye className="w-4 h-4" />
                            </span>
                          </button>
                        </td>
                        <td className="p-4 font-bold text-[var(--pk-text)] whitespace-nowrap">
                          {rec.teacherName}
                        </td>
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              rec.attendanceType === "check_in"
                                ? "bg-emerald-500/15 text-emerald-600"
                                : "bg-blue-500/15 text-blue-600"
                            }`}
                          >
                            {rec.attendanceType === "check_in" ? "Masuk" : "Pulang"}
                          </span>
                        </td>
                        <td className="p-4 text-xs text-[var(--pk-text)] whitespace-nowrap">
                          {rec.recordedAt.replace("T", " ")}
                        </td>
                        <td className="p-4">
                          <a
                            href={`https://maps.google.com/?q=${rec.latitude},${rec.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[var(--pk-primary)] hover:underline whitespace-nowrap"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            {rec.latitude}, {rec.longitude}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                        <td className="p-4 pr-6 text-xs text-[var(--pk-muted)]">
                          {rec.notes || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {previewRecord && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Pratinjau Selfie ${previewRecord.teacherName}`}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[var(--pk-text)]">
                      {previewRecord.teacherName}
                    </h3>
                    <p className="text-xs text-[var(--pk-muted)]">
                      {previewRecord.attendanceType === "check_in" ? "Masuk" : "Pulang"} •{" "}
                      {previewRecord.recordedAt.replace("T", " ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewRecord(null)}
                    aria-label="Tutup pratinjau selfie"
                    className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="rounded-2xl overflow-hidden border border-[var(--pk-border)] bg-[var(--pk-background)] max-h-[360px] flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewRecord.selfieDataUrl}
                    alt={`Selfie ${previewRecord.teacherName}`}
                    className="w-full max-h-[360px] object-contain"
                  />
                </div>

                <div className="text-xs text-[var(--pk-muted)] space-y-1">
                  <p className="font-mono text-[var(--pk-text)] font-bold">
                    Koordinat: {previewRecord.latitude}, {previewRecord.longitude}
                  </p>
                  {previewRecord.notes && <p>Catatan: {previewRecord.notes}</p>}
                </div>
              </div>
            </div>
          )}
        </div>
      </Layout>
    </RoleGuard>
  );
}
