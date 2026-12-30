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
      <div className="space-y-6">
        {/* Banner Hero dengan latar animasi & aksen gradasi */}
        <div className="relative overflow-hidden pk-gradient-bg text-white rounded-3xl p-8 md:p-10 shadow-xl">
          {/* Garis kontur abstrak artistik */}
          <svg
            aria-hidden="true"
            viewBox="0 0 800 260"
            fill="none"
            className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
            preserveAspectRatio="xMidYMid slice"
          >
            <path
              d="M-40 190 C 160 80, 360 250, 580 120 C 690 55, 760 110, 840 60"
              stroke="white"
              strokeWidth="1.5"
            />
            <path
              d="M-20 230 C 200 130, 410 270, 640 155 C 740 105, 790 150, 860 115"
              stroke="var(--pk-secondary)"
              strokeWidth="1.4"
            />
            <circle cx="710" cy="80" r="68" stroke="white" strokeWidth="1" />
            <circle cx="710" cy="80" r="105" stroke="white" strokeWidth="0.7" strokeDasharray="6 6" />
          </svg>
          {/* Ornamen orb animasi */}
          <div className="pk-orb-float absolute -right-10 -top-12 w-72 h-72 bg-white/15 rounded-full blur-2xl pointer-events-none" />
          <div className="pk-orb-float-reverse absolute right-24 -bottom-16 w-56 h-56 bg-[var(--pk-secondary)]/25 rounded-full blur-2xl pointer-events-none" />
          {/* Efek kilau cahaya halus */}
          <div className="pk-banner-shimmer absolute inset-y-0 w-44 bg-gradient-to-r from-transparent via-white/15 to-transparent pointer-events-none" />
          <svg
            aria-hidden="true"
            viewBox="0 0 600 120"
            preserveAspectRatio="none"
            className="absolute bottom-0 right-0 w-full md:w-2/3 h-24 text-white/10 pointer-events-none"
          >
            <path
              fill="currentColor"
              d="M0,96 C150,20 300,130 600,36 L600,120 L0,120 Z"
            />
          </svg>

          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-2 px-3.5 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold uppercase tracking-wider border border-white/15">
              <span className="w-2 h-2 rounded-full bg-[var(--pk-secondary)] animate-pulse" />
              Semester Genap 2026/2027
            </span>
            <h1 className="text-3xl md:text-4xl font-display font-extrabold mt-3 mb-2 tracking-tight drop-shadow-sm">
              Selamat Belajar, {studentName}! 👋
            </h1>
            <p className="text-white/90 text-sm md:text-base leading-relaxed">
              Anda terdaftar di {level} • Rombel {classGroup} dengan {subjectsCount} mata pelajaran aktif. Tetap semangat menyelesaikan modul dan tugas tepat waktu.
            </p>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[var(--pk-primary)] flex items-center justify-center font-bold">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--pk-muted)] uppercase">Mata Pelajaran</p>
              <p className="text-2xl font-display font-extrabold text-[var(--pk-text)] mt-0.5">{subjectsCount} Aktif</p>
            </div>
          </div>

          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--pk-muted)] uppercase">Tugas Selesai</p>
              <p className="text-2xl font-display font-extrabold text-[var(--pk-text)] mt-0.5">14 / 16</p>
            </div>
          </div>

          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--pk-muted)] uppercase">Kehadiran</p>
              <p className="text-2xl font-display font-extrabold text-[var(--pk-text)] mt-0.5">96%</p>
            </div>
          </div>

          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--pk-muted)] uppercase">Rata-rata Nilai</p>
              <p className="text-2xl font-display font-extrabold text-[var(--pk-text)] mt-0.5">88.5</p>
            </div>
          </div>
        </div>

        {/* Grid Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Active Modules & Tasks */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">Materi &amp; Modul Pembelajaran</h2>
                <Link href="/student/classes" className="text-xs font-bold text-[var(--pk-primary)] hover:underline">Lihat Semua</Link>
              </div>

              <div className="space-y-4">
                {[
                  { title: "Modul 3: Turunan Fungsi Aljabar", subject: "Matematika Paket C", progress: 80, tutor: "Drs. H. Ahmad Fauzi" },
                  { title: "Modul 4: Struktur Teks Eksposisi", subject: "Bahasa Indonesia", progress: 45, tutor: "Siti Aminah, M.Pd." },
                  { title: "Modul 2: Dinamika Penduduk Indonesia", subject: "Ilmu Pengetahuan Sosial", progress: 100, tutor: "Dra. Nur Indah" },
                ].map((mod, i) => (
                  <div key={i} className="p-4 rounded-2xl border border-[var(--pk-border)] hover:border-[var(--pk-primary)]/40 bg-[var(--pk-background)] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {mod.subject}
                      </span>
                      <h3 className="font-display font-bold text-[var(--pk-text)] text-base">{mod.title}</h3>
                      <p className="text-xs text-[var(--pk-muted)]">Tutor: {mod.tutor}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="w-28 bg-[var(--pk-border)] h-2.5 rounded-full overflow-hidden">
                        <div className="bg-[var(--pk-primary)] h-full rounded-full" style={{ width: `${mod.progress}%` }} />
                      </div>
                      <span className="text-xs font-bold text-[var(--pk-text)]">{mod.progress}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pending Tasks */}
            <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">Tugas &amp; Evaluasi Mendatang</h2>
                <span className="px-2.5 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-lg">2 Pending</span>
              </div>

              <div className="space-y-3">
                {[
                  { title: "Uji Kompetensi Aljabar Bab 3", deadline: "Besok, 23:59 WIB", status: "Belum Dikerjakan", badge: "bg-red-50 text-red-600 border-red-200" },
                  { title: "Esai Argumen Bahasa Indonesia", deadline: "3 Hari Lagi", status: "Dalam Pengerjaan", badge: "bg-amber-50 text-amber-600 border-amber-200" },
                ].map((task, i) => (
                  <div key={i} className="p-4 rounded-2xl border border-[var(--pk-border)] flex items-center justify-between gap-4 hover:bg-[var(--pk-hover)] transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-display font-bold text-sm text-[var(--pk-text)]">{task.title}</h4>
                        <p className="text-xs text-[var(--pk-muted)] mt-0.5">Tenggat: {task.deadline}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-3 py-1 rounded-xl border ${task.badge}`}>
                      {task.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Col: Schedule & Announcements */}
          <div className="space-y-6">
            <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
              <h2 className="text-lg font-display font-bold text-[var(--pk-text)] mb-4">Jadwal Pertemuan Hari Ini</h2>
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-800 uppercase">09:00 - 11:30 WIB</span>
                    <span className="px-2 py-0.5 bg-[var(--pk-primary)] text-white text-[10px] font-bold rounded-md animate-pulse">LIVE</span>
                  </div>
                  <h3 className="font-display font-bold text-slate-900">Matematika Wajib Paket C</h3>
                  <p className="text-xs text-slate-600">Drs. H. Ahmad Fauzi • Daring (Zoom)</p>
                  <Link
                    href="/student/meetings"
                    className="block text-center w-full mt-2 py-2 bg-[var(--pk-primary)] text-white rounded-xl text-xs font-bold shadow hover:bg-[var(--pk-primary-hover)] transition-colors"
                  >
                    Gabung Pertemuan
                  </Link>
                </div>
              </div>
            </div>

            <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
              <h2 className="text-lg font-display font-bold text-[var(--pk-text)] mb-4">Pengumuman PKBM</h2>
              <div className="space-y-3 text-sm">
                <div className="p-3.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                  <p className="font-bold text-[var(--pk-text)] text-xs">Jadwal Ujian Semester</p>
                  <p className="text-[var(--pk-muted)] text-xs mt-1">Ujian akhir semester genap akan dimulai pada tanggal 15 Januari 2027.</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                  <p className="font-bold text-[var(--pk-text)] text-xs">Pengumpulan Raport Siswa</p>
                  <p className="text-[var(--pk-muted)] text-xs mt-1">Silakan unduh raport semester lalu di menu nilai.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
    </RoleGuard>
  );
}
