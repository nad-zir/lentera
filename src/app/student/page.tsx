"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { BookOpen, Users, Award, Calendar, Clock, CheckCircle2, FileText, ArrowRight } from "lucide-react";

const STUDENT_ROLES: UserRole[] = ["student"];

export default function StudentDashboard() {
  const [studentName, setStudentName] = useState("Murid PKBM");
  const [classGroup, setClassGroup] = useState("Belum ditempatkan");
  const [level, setLevel] = useState("PKBM");
  const [subjectsCount, setSubjectsCount] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      const client = getSupabaseBrowserClient();
      if (!client) return;
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/portal/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok || !active) return;
      const payload = (await res.json()) as {
        profile?: { full_name?: string };
        studentData?: {
          classGroup: string;
          level: string;
          subjectsCount: number;
        };
      };
      if (!active) return;
      if (payload.profile?.full_name) setStudentName(payload.profile.full_name);
      if (payload.studentData) {
        setClassGroup(payload.studentData.classGroup);
        setLevel(payload.studentData.level);
        setSubjectsCount(payload.studentData.subjectsCount);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <RoleGuard allowedRoles={STUDENT_ROLES}>
    <Layout>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Bento Hero Tile */}
        <div className="md:col-span-8 relative overflow-hidden pk-gradient-bg text-white rounded-3xl p-7 md:p-8 shadow-xl flex flex-col justify-between min-h-[210px]">
          <div className="pk-orb-float absolute -right-10 -top-12 w-64 h-64 bg-white/15 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold uppercase tracking-wider border border-white/15">
              <span className="w-2 h-2 rounded-full bg-[var(--pk-secondary)] animate-pulse" />
              Portal Belajar Siswa
            </span>
            <h1 className="text-3xl font-display font-extrabold mt-3 mb-2 tracking-tight">
              Selamat Belajar, {studentName}!
            </h1>
            <p className="text-white/90 text-sm leading-relaxed">
              {level} • Rombel {classGroup} ({subjectsCount} mata pelajaran aktif).
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-2.5 mt-4">
            <Link
              href="/student/classes"
              className="px-4 py-2.5 bg-white text-[var(--pk-primary)] rounded-xl font-bold text-xs shadow-md"
            >
              Buka Materi Kelas
            </Link>
            <Link
              href="/student/assignments"
              className="px-4 py-2.5 bg-white/15 border border-white/20 rounded-xl font-bold text-xs"
            >
              Lihat Tugas &amp; Evaluasi
            </Link>
          </div>
        </div>

        {/* Bento Stats 2x2 Tile */}
        <div className="md:col-span-4 grid grid-cols-2 gap-4">
          <div className="bg-[var(--pk-surface)] p-5 rounded-3xl border border-[var(--pk-border)] shadow-sm flex flex-col justify-between">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[var(--pk-primary)] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="mt-3">
              <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">{subjectsCount}</p>
              <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase mt-0.5">Mapel Aktif</p>
            </div>
          </div>

          <div className="bg-[var(--pk-surface)] p-5 rounded-3xl border border-[var(--pk-border)] shadow-sm flex flex-col justify-between">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div className="mt-3">
              <p className="text-lg font-display font-extrabold text-[var(--pk-text)] truncate">{classGroup}</p>
              <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase mt-0.5">Rombel</p>
            </div>
          </div>

          <Link href="/student/meetings" className="bg-[var(--pk-surface)] p-5 rounded-3xl border border-[var(--pk-border)] shadow-sm hover:border-[var(--pk-primary)] transition-colors flex flex-col justify-between">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-display font-bold text-[var(--pk-text)]">Pertemuan</p>
              <p className="text-[11px] text-[var(--pk-muted)] mt-0.5">Lihat jadwal</p>
            </div>
          </Link>

          <Link href="/student/grades" className="bg-[var(--pk-surface)] p-5 rounded-3xl border border-[var(--pk-border)] shadow-sm hover:border-[var(--pk-primary)] transition-colors flex flex-col justify-between">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-display font-bold text-[var(--pk-text)]">Nilai &amp; Raport</p>
              <p className="text-[11px] text-[var(--pk-muted)] mt-0.5">Cek hasil</p>
            </div>
          </Link>
        </div>

        {/* Bento Materi & Tugas Tiles */}
        <div className="md:col-span-7 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">Akses Materi Pembelajaran</h2>
            <Link href="/student/classes" className="text-xs font-bold text-[var(--pk-primary)] hover:underline">Buka Kelas</Link>
          </div>
          <p className="text-xs text-[var(--pk-muted)]">
            Materi terbaru dari tutor Anda akan muncul di halaman Kelas Saya sesuai jadwal terbit masing-masing BAB.
          </p>
          <Link
            href="/student/classes"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] text-xs font-bold text-[var(--pk-text)]"
          >
            <BookOpen className="w-4 h-4 text-[var(--pk-primary)]" />
            <span>Lihat Daftar Materi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="md:col-span-5 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">Tugas &amp; Evaluasi</h2>
            <Link href="/student/assignments" className="text-xs font-bold text-[var(--pk-primary)] hover:underline">Buka Tugas</Link>
          </div>
          <p className="text-xs text-[var(--pk-muted)]">
            Kerjakan tugas harian, sumatif BAB, maupun ujian yang diterbitkan guru untuk kelas {classGroup}.
          </p>
          <Link
            href="/student/assignments"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl pk-gradient-bg text-white text-xs font-bold shadow"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Kerjakan Tugas</span>
          </Link>
        </div>

        {/* Bottom Bento Row: 3 Varied Tiles */}
        <div className="md:col-span-4 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-3">
          <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--pk-primary)]" />
            Identitas Rombel
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="text-[var(--pk-muted)]">Jenjang</span>
              <span className="font-bold text-[var(--pk-text)]">{level}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="text-[var(--pk-muted)]">Rombel</span>
              <span className="font-bold text-[var(--pk-text)]">{classGroup}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="text-[var(--pk-muted)]">Mapel Aktif</span>
              <span className="font-bold text-[var(--pk-text)]">{subjectsCount} Mapel</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-4 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-3">
          <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--pk-primary)]" />
            Alur Belajar Mandiri
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">1</span>
              <span className="font-semibold text-[var(--pk-text)]">Pelajari materi BAB di Kelas Saya</span>
            </div>
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">2</span>
              <span className="font-semibold text-[var(--pk-text)]">Ikuti jadwal pertemuan bersama tutor</span>
            </div>
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">3</span>
              <span className="font-semibold text-[var(--pk-text)]">Selesaikan tugas &amp; pantau nilai</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-4 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-3">
          <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--pk-primary)]" />
            Pintasan Siswa
          </h2>
          <div className="grid grid-cols-1 gap-2">
            {[
              { label: "Jadwal Pertemuan", href: "/student/meetings" },
              { label: "Nilai & Raport", href: "/student/grades" },
              { label: "Profil & Ganti Password", href: "/student/profile" },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="py-2.5 px-3.5 rounded-xl text-xs font-bold text-[var(--pk-text)] bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] hover:text-[var(--pk-primary)] transition-colors flex items-center justify-between"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </Layout>
    </RoleGuard>
  );
}
