"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  loadSharedMaterials,
  type MaterialRecord,
} from "@/lib/storage/materials-store";
import {
  getCachedTeacherAssignments,
  fetchTeacherAssignments,
  type TeacherAssignedClass,
} from "@/lib/supabase/teacher-portal";
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Layers,
  ArrowRight,
  Plus,
} from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];

interface AssignedClassItem {
  id: string;
  subject: string;
  classGroup: string;
  level: string;
  students: number;
  chaptersCount: number;
}

export default function TeacherClassesPage() {
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [assignedClasses, setAssignedClasses] = useState<TeacherAssignedClass[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setMaterials(loadSharedMaterials());
    const cached = getCachedTeacherAssignments();
    if (cached.length > 0) {
      setAssignedClasses(cached);
      setIsLoading(false);
    }

    let active = true;
    fetchTeacherAssignments()
      .then((rows) => {
        if (!active) return;
        setAssignedClasses(rows);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <LayoutDashboard className="w-6 h-6 text-[var(--pk-primary)]" />
                Kelas Saya &amp; Pengelolaan Materi
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Pilih kelas yang Anda ampu untuk mengelola materi pembelajaran (PDF, Word, Excel, PowerPoint, Gambar, Video) dan jadwal.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/teacher/chapters"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold hover:border-[var(--pk-primary)]"
              >
                <Layers className="w-4 h-4 text-[var(--pk-primary)]" />
                BAB &amp; TP
              </Link>
              <Link
                href="/teacher/materials"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-xs font-bold shadow-md"
              >
                <Plus className="w-4 h-4" />
                Kelola Materi &amp; Jadwal
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {isLoading && assignedClasses.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 bg-[var(--pk-surface)] p-8 rounded-2xl border border-[var(--pk-border)] text-center text-sm text-[var(--pk-muted)]">
                Memuat daftar kelas Anda...
              </div>
            ) : assignedClasses.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 bg-[var(--pk-surface)] p-8 rounded-2xl border border-[var(--pk-border)] text-center text-sm text-[var(--pk-muted)]">
                Belum ada kelas dan mata pelajaran yang ditugaskan ke akun Anda.
              </div>
            ) : (
              assignedClasses.map((item) => {
              const classMaterials = materials.filter(
                (m) =>
                  m.classGroup === item.classGroup &&
                  m.subject === item.subject
              );

              return (
                <div
                  key={item.id}
                  className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-[var(--pk-primary)]">
                      {item.level}
                    </span>
                    <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                      {item.subject}
                    </h2>
                    <p className="text-xs font-semibold text-[var(--pk-muted)]">
                      Rombel: {item.classGroup}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[var(--pk-border)] flex items-center justify-between text-xs text-[var(--pk-muted)]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Users className="w-4 h-4" />
                      {item.students} Siswa
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <BookOpen className="w-4 h-4" />
                      {classMaterials.length} Materi
                    </span>
                  </div>

                  <Link
                    href={`/teacher/materials?classGroup=${encodeURIComponent(
                      item.classGroup
                    )}&subject=${encodeURIComponent(item.subject)}`}
                    className="w-full py-2.5 px-4 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] text-xs font-bold text-[var(--pk-text)] flex items-center justify-between transition-colors"
                  >
                    <span>Buka Materi Kelas Ini</span>
                    <ArrowRight className="w-4 h-4 text-[var(--pk-primary)]" />
                  </Link>
                </div>
              );
            })
            )}
          </div>
        </div>
      </Layout>
    </RoleGuard>
  );
}
