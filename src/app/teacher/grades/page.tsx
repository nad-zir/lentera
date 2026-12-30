"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  loadSharedAssessments,
  loadAssessmentAttempts,
  type AssessmentRecord,
  type AssessmentAttemptRecord,
} from "@/lib/storage/assessments-store";
import {
  loadSharedGrades,
  saveSharedGrades,
  loadSharedReportCards,
  saveSharedReportCards,
  type StudentGradeRecord,
  type ReportCardSummaryRecord,
} from "@/lib/storage/grades-store";
import {
  calculateFinalScore,
  clampScore,
  getGradePredicate,
} from "@/lib/validation/grades";
import { BarChart, Save, Download, CheckCircle2, User, Award, FileCheck2 } from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];

type GradeViewMode = "all" | "by_class" | "by_student";

export default function TeacherGradesPage() {
  const [grades, setGrades] = useState<StudentGradeRecord[]>([]);
  const [reportCards, setReportCards] = useState<ReportCardSummaryRecord[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttemptRecord[]>([]);
  const [viewMode, setViewMode] = useState<GradeViewMode>("by_student");
  const [filterClass, setFilterClass] = useState<string>("Paket C - IPS 1");
  const [selectedStudent, setSelectedStudent] = useState<string>("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const loaded = loadSharedGrades();
    setGrades(loaded);
    setReportCards(loadSharedReportCards());
    setAssessments(loadSharedAssessments());
    setAttempts(loadAssessmentAttempts());
    if (loaded.length > 0) {
      setSelectedStudent(loaded[0].studentName);
      setFilterClass(loaded[0].classGroup);
    }
  }, []);

  const classOptions = Array.from(new Set(grades.map((g) => g.classGroup)));
  const allStudents = Array.from(new Set(grades.map((g) => g.studentName)));

  const activeStudentName =
    selectedStudent && allStudents.includes(selectedStudent)
      ? selectedStudent
      : allStudents[0] || "";

  const displayedGrades = grades.filter((g) => {
    if (viewMode === "all") return true;
    if (viewMode === "by_class") return g.classGroup === filterClass;
    return g.studentName === activeStudentName;
  });

  const averageScore =
    displayedGrades.length > 0
      ? (
          displayedGrades.reduce((acc, row) => acc + row.finalScore, 0) /
          displayedGrades.length
        ).toFixed(1)
      : "0.0";

  const studentReportCard =
    viewMode === "by_student"
      ? reportCards.find((rc) => rc.studentName === activeStudentName)
      : undefined;

  const updateGradeField = (
    id: string,
    field: "taskScore" | "midtermScore" | "finalExamScore" | "feedback",
    value: string | number
  ) => {
    setGrades((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, [field]: value };
        if (
          field === "taskScore" ||
          field === "midtermScore" ||
          field === "finalExamScore"
        ) {
          next.taskScore = clampScore(Number(next.taskScore));
          next.midtermScore = clampScore(Number(next.midtermScore));
          next.finalExamScore = clampScore(Number(next.finalExamScore));
          next.finalScore = calculateFinalScore(
            next.taskScore,
            next.midtermScore,
            next.finalExamScore
          );
          next.predicate = getGradePredicate(next.finalScore);
        }
        return next;
      })
    );
  };

  const handleSaveAll = () => {
    saveSharedGrades(grades);
    setSavedNotice(
      "Rekap nilai berhasil disimpan dan disinkronkan ke tampilan siswa."
    );
  };

  const toggleReportCardPublish = (id: string) => {
    const updated = reportCards.map((rc) => {
      if (rc.id !== id) return rc;
      const nextStatus: ReportCardSummaryRecord["status"] =
        rc.status === "published" ? "draft" : "published";
      return {
        ...rc,
        status: nextStatus,
        publishedAt:
          nextStatus === "published" ? new Date().toISOString().slice(0, 16) : undefined,
      };
    });
    setReportCards(updated);
    saveSharedReportCards(updated);
    setSavedNotice("Status publikasi rapor siswa berhasil diperbarui.");
  };

  const handleExportExcel = () => {
    const esc = (v: string | number) =>
      String(v)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const rowsHtml = displayedGrades
      .map(
        (g) => `<tr>
          <td>${esc(g.studentName)}</td>
          <td>${esc(g.classGroup)}</td>
          <td>${esc(g.subject)}</td>
          <td style="text-align:center;">${g.taskScore}</td>
          <td style="text-align:center;">${g.midtermScore}</td>
          <td style="text-align:center;">${g.finalExamScore}</td>
          <td style="text-align:center;font-weight:bold;">${g.finalScore}</td>
          <td style="text-align:center;">${esc(g.predicate)}</td>
          <td>${esc(g.feedback)}</td>
        </tr>`
      )
      .join("");

    const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1" cellspacing="0" cellpadding="6">
    <thead>
      <tr style="background:#065f46;color:#ffffff;font-weight:bold;">
        <th>Nama Siswa</th>
        <th>Kelas</th>
        <th>Mata Pelajaran</th>
        <th>Tugas</th>
        <th>UTS</th>
        <th>UAS</th>
        <th>Nilai Akhir</th>
        <th>Predikat</th>
        <th>Catatan Tutor</th>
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
    const suffix =
      viewMode === "all"
        ? "semua-siswa"
        : viewMode === "by_class"
        ? filterClass.toLowerCase().replace(/\s+/g, "-")
        : activeStudentName.toLowerCase().replace(/\s+/g, "-");
    link.href = url;
    link.download = `rekap-nilai-${suffix}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <BarChart className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Penilaian &amp; Rekap Nilai Siswa
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Tampilkan semua siswa, per kelas, atau per nama siswa, lalu ekspor langsung ke Excel (30% Tugas, 30% UTS, 40% UAS).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold hover:border-[var(--pk-primary)] cursor-pointer"
              >
                <Download className="w-4 h-4 text-[var(--pk-primary)]" />
                Ekspor Excel (.xls)
              </button>
              <button
                type="button"
                onClick={handleSaveAll}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-xs font-bold shadow-md cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Simpan Nilai
              </button>
            </div>
          </div>

          {savedNotice && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {savedNotice}
              </span>
              <button
                type="button"
                onClick={() => setSavedNotice(null)}
                className="underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Mode Tampilan: Semua / Per Kelas / Per Nama Siswa */}
          <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all" as const, label: "Semua Siswa" },
                  { id: "by_class" as const, label: "Per Kelas" },
                  { id: "by_student" as const, label: "Per Nama Siswa" },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      viewMode === mode.id
                        ? "bg-[var(--pk-primary)] text-white"
                        : "bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)] hover:border-[var(--pk-primary)]/50"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="text-[var(--pk-muted)] font-semibold">
                  {displayedGrades.length} entri • {assessments.length} asesmen ({attempts.length} attempt)
                </span>
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-[var(--pk-primary)] font-extrabold">
                  <Award className="w-3.5 h-3.5" />
                  Rata-rata: {averageScore}
                </span>
              </div>
            </div>

            {viewMode === "by_class" && (
              <div>
                <label
                  htmlFor="grade-class-filter"
                  className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5"
                >
                  Pilih Kelas
                </label>
                <select
                  id="grade-class-filter"
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="w-full sm:w-72 px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                >
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {viewMode === "by_student" && (
              <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                <div className="w-full sm:w-72">
                  <label
                    htmlFor="grade-student-filter"
                    className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1.5"
                  >
                    Pilih Nama Siswa
                  </label>
                  <select
                    id="grade-student-filter"
                    value={activeStudentName}
                    onChange={(e) => setSelectedStudent(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold"
                  >
                    {allStudents.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--pk-muted)] pb-2">
                  <User className="w-4 h-4 text-[var(--pk-primary)]" />
                  Menampilkan nilai khusus untuk{" "}
                  <strong className="text-[var(--pk-text)]">{activeStudentName}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Tabel Nilai */}
          <div className="bg-[var(--pk-surface)] rounded-2xl border border-[var(--pk-border)] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                    {viewMode !== "by_student" && <th className="p-4">Siswa</th>}
                    <th className="p-4">Mata Pelajaran</th>
                    <th className="p-4">Tugas</th>
                    <th className="p-4">UTS</th>
                    <th className="p-4">UAS</th>
                    <th className="p-4">Nilai Akhir</th>
                    <th className="p-4 pr-6">Catatan Tutor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pk-border)] text-sm">
                  {displayedGrades.map((g) => (
                    <tr key={g.id} className="hover:bg-[var(--pk-hover)] transition-colors">
                      {viewMode !== "by_student" && (
                        <td className="p-4 font-bold text-[var(--pk-text)] whitespace-nowrap">
                          {g.studentName}
                        </td>
                      )}
                      <td className="p-4">
                        <div className="font-bold text-[var(--pk-text)]">{g.subject}</div>
                        <div className="text-[11px] text-[var(--pk-muted)]">{g.classGroup}</div>
                      </td>
                      <td className="p-4">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`Nilai tugas ${g.studentName} ${g.subject}`}
                          value={g.taskScore}
                          onChange={(e) =>
                            updateGradeField(g.id, "taskScore", Number(e.target.value))
                          }
                          className="w-16 px-2 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold"
                        />
                      </td>
                      <td className="p-4">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`Nilai UTS ${g.studentName} ${g.subject}`}
                          value={g.midtermScore}
                          onChange={(e) =>
                            updateGradeField(g.id, "midtermScore", Number(e.target.value))
                          }
                          className="w-16 px-2 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold"
                        />
                      </td>
                      <td className="p-4">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`Nilai UAS ${g.studentName} ${g.subject}`}
                          value={g.finalExamScore}
                          onChange={(e) =>
                            updateGradeField(g.id, "finalExamScore", Number(e.target.value))
                          }
                          className="w-16 px-2 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold"
                        />
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span className="font-extrabold text-[var(--pk-primary)] mr-1.5">
                          {g.finalScore}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600">
                          {g.predicate}
                        </span>
                      </td>
                      <td className="p-4 pr-6 min-w-[220px]">
                        <input
                          type="text"
                          aria-label={`Catatan ${g.studentName} ${g.subject}`}
                          value={g.feedback}
                          onChange={(e) =>
                            updateGradeField(g.id, "feedback", e.target.value)
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Publikasi Rapor Siswa Terpilih */}
          {studentReportCard && (
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <FileCheck2 className="w-5 h-5 text-[var(--pk-primary)] shrink-0" />
                <div>
                  <h2 className="text-sm font-display font-bold text-[var(--pk-text)]">
                    Status Rapor — {studentReportCard.studentName}
                  </h2>
                  <p className="text-xs text-[var(--pk-muted)]">
                    {studentReportCard.classGroup} • {studentReportCard.semesterLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleReportCardPublish(studentReportCard.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                  studentReportCard.status === "published"
                    ? "bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25"
                    : "bg-amber-500/15 text-amber-600 hover:bg-amber-500/25"
                }`}
              >
                {studentReportCard.status === "published"
                  ? "Diterbitkan (Tarik)"
                  : "Draft (Terbitkan)"}
              </button>
            </div>
          )}
        </div>
      </Layout>
    </RoleGuard>
  );
}
