"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  loadAssessmentAttempts,
  loadSharedAssessments,
  type AssessmentAttemptRecord,
  type AssessmentRecord,
} from "@/lib/storage/assessments-store";
import {
  loadSharedGrades,
  loadSharedReportCards,
  type StudentGradeRecord,
  type ReportCardSummaryRecord,
} from "@/lib/storage/grades-store";
import { Award, BookOpen, CheckCircle2, Printer, Lock } from "lucide-react";

const STUDENT_ROLES: UserRole[] = ["student"];
const CURRENT_STUDENT_NAME = "Budi Santoso";
const CURRENT_CLASS_GROUP = "Paket C - IPS 1";

export default function StudentGradesPage() {
  const [grades, setGrades] = useState<StudentGradeRecord[]>([]);
  const [reportCard, setReportCard] = useState<ReportCardSummaryRecord | null>(null);
  const [attempts, setAttempts] = useState<AssessmentAttemptRecord[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);

  useEffect(() => {
    const allGrades = loadSharedGrades();
    setGrades(
      allGrades.filter(
        (g) =>
          g.studentName === CURRENT_STUDENT_NAME &&
          g.classGroup === CURRENT_CLASS_GROUP
      )
    );
    const allCards = loadSharedReportCards();
    const myCard =
      allCards.find(
        (rc) =>
          rc.studentName === CURRENT_STUDENT_NAME &&
          rc.classGroup === CURRENT_CLASS_GROUP
      ) || null;
    setReportCard(myCard);
    setAttempts(loadAssessmentAttempts());
    setAssessments(loadSharedAssessments());
  }, []);

  const averageGrade =
    grades.length > 0
      ? (
          grades.reduce((acc, row) => acc + row.finalScore, 0) / grades.length
        ).toFixed(1)
      : "0.0";

  const isPublished = reportCard?.status === "published";

  return (
    <RoleGuard allowedRoles={STUDENT_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Award className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Nilai &amp; Rapor Saya
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Ringkasan capaian nilai per mata pelajaran untuk {CURRENT_STUDENT_NAME} ({CURRENT_CLASS_GROUP}).
              </p>
            </div>
            {isPublished && (
              <button
                type="button"
                onClick={() => window.print()}
                className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" />
                Cetak Rapor
              </button>
            )}
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-[var(--pk-primary)] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">Rata-rata Nilai</p>
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">{averageGrade}</p>
              </div>
            </div>
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">Mata Pelajaran</p>
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">
                  {grades.length} Mapel
                </p>
              </div>
            </div>
            <div className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase">Status Rapor</p>
                <p className={`text-2xl font-display font-extrabold ${isPublished ? "text-emerald-600" : "text-amber-600"}`}>
                  {isPublished ? "Diterbitkan" : "Menunggu Publikasi"}
                </p>
              </div>
            </div>
          </div>

          {!isPublished ? (
            <div className="bg-[var(--pk-surface)] p-8 rounded-2xl border border-[var(--pk-border)] text-center space-y-2">
              <Lock className="w-8 h-8 text-amber-500 mx-auto" />
              <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
                Rapor Semester Belum Diterbitkan
              </h2>
              <p className="text-xs text-[var(--pk-muted)] max-w-md mx-auto">
                Rapor resmi akan tampil di sini setelah guru/wali kelas mempublikasikannya.
              </p>
            </div>
          ) : (
            <div className="bg-[var(--pk-surface)] rounded-2xl border border-[var(--pk-border)] shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider">
                      <th className="p-4">Mata Pelajaran</th>
                      <th className="p-4">Tugas</th>
                      <th className="p-4">UTS</th>
                      <th className="p-4">UAS</th>
                      <th className="p-4">Nilai Akhir</th>
                      <th className="p-4">Predikat</th>
                      <th className="p-4 pr-6">Catatan Tutor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--pk-border)] text-sm">
                    {grades.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--pk-hover)] transition-colors">
                        <td className="p-4">
                          <div className="font-bold text-[var(--pk-text)]">{row.subject}</div>
                          <div className="text-[11px] text-[var(--pk-muted)]">{row.teacherName}</div>
                        </td>
                        <td className="p-4 font-semibold text-[var(--pk-text)]">{row.taskScore}</td>
                        <td className="p-4 font-semibold text-[var(--pk-text)]">{row.midtermScore}</td>
                        <td className="p-4 font-semibold text-[var(--pk-text)]">{row.finalExamScore}</td>
                        <td className="p-4 font-extrabold text-[var(--pk-primary)]">{row.finalScore}</td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600">
                            {row.predicate}
                          </span>
                        </td>
                        <td className="p-4 pr-6 text-xs text-[var(--pk-muted)]">{row.feedback}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {reportCard?.homeroomNote && (
                <div className="p-4 border-t border-[var(--pk-border)] bg-[var(--pk-background)] text-xs text-[var(--pk-text)]">
                  <strong>Catatan Wali Kelas:</strong> {reportCard.homeroomNote}
                </div>
              )}
            </div>
          )}

          {/* Live Assessment Attempts History */}
          {attempts.length > 0 && (
            <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-3">
              <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
                Riwayat Pengumpulan Asesmen
              </h2>
              <div className="space-y-2">
                {attempts.map((att) => {
                  const asm = assessments.find((a) => a.id === att.assessmentId);
                  return (
                    <div
                      key={att.id}
                      className="p-3.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-bold text-[var(--pk-text)]">
                          {asm?.title || att.assessmentId}
                        </p>
                        <p className="text-xs text-[var(--pk-muted)]">
                          Status: {att.status === "graded" ? "Sudah Dinilai" : "Menunggu Penilaian Guru"}
                        </p>
                      </div>
                      <span className="text-sm font-extrabold text-[var(--pk-primary)]">
                        {typeof att.finalScore === "number" ? att.finalScore : att.autoScore}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Layout>
    </RoleGuard>
  );
}
