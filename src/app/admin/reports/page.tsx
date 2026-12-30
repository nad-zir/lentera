"use client";

import { useState } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { BarChart, Download, Users, Award, Calendar, CheckCircle2 } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin", "principal"];

interface ClassReportRow {
  id: string;
  program: "Paket A" | "Paket B" | "Paket C";
  classGroup: string;
  homeroomTeacher: string;
  studentCount: number;
  attendanceRate: number;
  averageScore: number;
  completionRate: number;
  status: "Terverifikasi" | "Menunggu Rekap";
}

const REPORT_ROWS: ClassReportRow[] = [
  {
    id: "rep-1",
    program: "Paket C",
    classGroup: "Paket C - IPA 1",
    homeroomTeacher: "Drs. H. Ahmad Fauzi",
    studentCount: 28,
    attendanceRate: 95,
    averageScore: 86.4,
    completionRate: 92,
    status: "Terverifikasi",
  },
  {
    id: "rep-2",
    program: "Paket C",
    classGroup: "Paket C - IPS 1",
    homeroomTeacher: "Dra. Hj. Nurul Hidayah",
    studentCount: 35,
    attendanceRate: 94,
    averageScore: 85.1,
    completionRate: 88,
    status: "Terverifikasi",
  },
  {
    id: "rep-3",
    program: "Paket B",
    classGroup: "Paket B - Kelas 8",
    homeroomTeacher: "Siti Aminah, M.Pd.",
    studentCount: 42,
    attendanceRate: 92,
    averageScore: 83.7,
    completionRate: 85,
    status: "Menunggu Rekap",
  },
  {
    id: "rep-4",
    program: "Paket A",
    classGroup: "Paket A - Kelas 5",
    homeroomTeacher: "Bambang Sutrisno, S.Pd.",
    studentCount: 31,
    attendanceRate: 96,
    averageScore: 87.2,
    completionRate: 94,
    status: "Terverifikasi",
  },
];

export default function AdminReportsPage() {
  const [selectedProgram, setSelectedProgram] = useState<string>("Semua");
  const [selectedSemester, setSelectedSemester] = useState<string>("Semester Genap 2026/2027");
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const filteredRows = REPORT_ROWS.filter(
    (row) => selectedProgram === "Semua" || row.program === selectedProgram
  );

  const totalStudents = filteredRows.reduce((acc, r) => acc + r.studentCount, 0);
  const avgAttendance =
    filteredRows.length > 0
      ? (filteredRows.reduce((acc, r) => acc + r.attendanceRate, 0) / filteredRows.length).toFixed(1)
      : "0.0";
  const avgScore =
    filteredRows.length > 0
      ? (filteredRows.reduce((acc, r) => acc + r.averageScore, 0) / filteredRows.length).toFixed(1)
      : "0.0";
  const verifiedCount = filteredRows.filter((r) => r.status === "Terverifikasi").length;

  const handleExportCsv = () => {
    const header = "Program,Rombel,Wali Kelas,Jumlah Murid,Kehadiran (%),Rata-rata Nilai,Ketuntasan (%),Status\n";
    const body = filteredRows
      .map(
        (r) =>
          `"${r.program}","${r.classGroup}","${r.homeroomTeacher}",${r.studentCount},${r.attendanceRate},${r.averageScore},${r.completionRate},"${r.status}"`
      )
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `laporan-akademik-${selectedProgram.toLowerCase().replace(/\s+/g, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setExportMessage(`Laporan CSV (${filteredRows.length} rombel) berhasil diunduh.`);
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <BarChart className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Laporan &amp; Statistik Akademik
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Rekapitulasi kehadiran, ketuntasan modul, dan rata-rata capaian belajar per rombongan belajar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              Unduh Laporan CSV
            </button>
          </div>

          {exportMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 flex items-center justify-between gap-3">
              <span>{exportMessage}</span>
              <button
                type="button"
                onClick={() => setExportMessage(null)}
                className="underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Filter Bar */}
          <div className="bg-[var(--pk-surface)] p-4 rounded-2xl border border-[var(--pk-border)] shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {["Semua", "Paket A", "Paket B", "Paket C"].map((prog) => (
                <button
                  key={prog}
                  type="button"
                  onClick={() => setSelectedProgram(prog)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    selectedProgram === prog
                      ? "bg-[var(--pk-primary)] text-white"
                      : "bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)] hover:border-[var(--pk-primary)]/50"
                  }`}
                >
                  {prog}
                </button>
              ))}
            </div>
            <select
              aria-label="Pilih Semester"
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
            >
              <option value="Semester Genap 2026/2027">Semester Genap 2026/2027</option>
              <option value="Semester Ganjil 2026/2027">Semester Ganjil 2026/2027</option>
            </select>
          </div>

          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-[var(--pk-primary)] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">Murid Terdata</p>
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">{totalStudents}</p>
              </div>
            </div>
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">Rata-rata Kehadiran</p>
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">{avgAttendance}%</p>
              </div>
            </div>
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">Rata-rata Nilai</p>
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">{avgScore}</p>
              </div>
            </div>
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">Rombel Terverifikasi</p>
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">
                  {verifiedCount} / {filteredRows.length}
                </p>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="bg-[var(--pk-surface)] rounded-2xl border border-[var(--pk-border)] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                    <th className="p-4">Rombel</th>
                    <th className="p-4">Wali Kelas</th>
                    <th className="p-4">Murid</th>
                    <th className="p-4">Kehadiran</th>
                    <th className="p-4">Rata-rata Nilai</th>
                    <th className="p-4">Ketuntasan</th>
                    <th className="p-4 pr-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pk-border)] text-sm">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-[var(--pk-hover)] transition-colors">
                      <td className="p-4 font-bold text-[var(--pk-text)]">
                        <div>{row.classGroup}</div>
                        <div className="text-[11px] font-semibold text-[var(--pk-muted)]">{row.program}</div>
                      </td>
                      <td className="p-4 text-[var(--pk-text)]">{row.homeroomTeacher}</td>
                      <td className="p-4 font-semibold text-[var(--pk-text)]">{row.studentCount}</td>
                      <td className="p-4 font-semibold text-[var(--pk-text)]">{row.attendanceRate}%</td>
                      <td className="p-4 font-bold text-[var(--pk-primary)]">{row.averageScore}</td>
                      <td className="p-4 font-semibold text-[var(--pk-text)]">{row.completionRate}%</td>
                      <td className="p-4 pr-6 text-right whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            row.status === "Terverifikasi"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-amber-500/15 text-amber-600"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Layout>
    </RoleGuard>
  );
}
