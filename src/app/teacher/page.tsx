"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  BookOpen,
  Users,
  Calendar,
  CheckSquare,
  Award,
  ClipboardList,
  ArrowRight,
  Clock,
  Camera,
  MessageSquare,
  TrendingUp,
} from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];

interface TeacherClassItem {
  id: string;
  subject: string;
  classGroup: string;
  level: string;
  students: number;
  chaptersCount: number;
}

export default function TeacherDashboard() {
  const [teacherName, setTeacherName] = useState("Guru PKBM");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [activeClassesCount, setActiveClassesCount] = useState(0);
  const [totalStudents, setTotalStudents] = useState(0);
  const [classes, setClasses] = useState<TeacherClassItem[]>([]);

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
        profile?: { full_name?: string; email?: string };
        teacherData?: {
          activeClassesCount: number;
          totalStudents: number;
          classes: TeacherClassItem[];
        };
      };
      if (!active) return;
      if (payload.profile?.full_name) setTeacherName(payload.profile.full_name);
      if (payload.profile?.email) setTeacherEmail(payload.profile.email);
      if (payload.teacherData) {
        setActiveClassesCount(payload.teacherData.activeClassesCount);
        setTotalStudents(payload.teacherData.totalStudents);
        setClasses(payload.teacherData.classes);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const stats = [
    { label: "Kelas Aktif", value: String(activeClassesCount), icon: BookOpen, note: "Penugasan mengajar", color: "bg-emerald-50 text-emerald-600" },
    { label: "Siswa Binaan", value: String(totalStudents), icon: Users, note: "Total siswa di rombel", color: "bg-blue-50 text-blue-600" },
    { label: "Tugas Dikumpulkan", value: "0", icon: CheckSquare, note: "Perlu penilaian", color: "bg-amber-50 text-amber-600" },
    { label: "Jadwal Mengajar", value: "0", icon: Calendar, note: "Hari ini", color: "bg-purple-50 text-purple-600" },
  ];

  const submissions: { title: string; student: string; time: string; badge: string }[] = [];

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
    <Layout>
      <div className="space-y-6">
        {/* Hero Banner */}
        <div className="relative overflow-hidden pk-gradient-bg text-white rounded-3xl p-8 shadow-xl">
          <svg
            aria-hidden="true"
            viewBox="0 0 800 220"
            fill="none"
            className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
            preserveAspectRatio="xMidYMid slice"
          >
            <path
              d="M-40 160 C 160 60, 360 210, 580 100 C 690 45, 760 95, 840 50"
              stroke="white"
              strokeWidth="1.5"
            />
            <circle cx="710" cy="70" r="64" stroke="white" strokeWidth="1" />
            <circle cx="710" cy="70" r="98" stroke="var(--pk-secondary)" strokeWidth="0.8" strokeDasharray="6 6" />
          </svg>
          <div className="pk-orb-float absolute -right-10 -top-12 w-72 h-72 bg-white/15 rounded-full blur-2xl pointer-events-none" />
          <div className="pk-orb-float-reverse absolute right-24 -bottom-16 w-56 h-56 bg-[var(--pk-secondary)]/25 rounded-full blur-2xl pointer-events-none" />
          <div className="pk-banner-shimmer absolute inset-y-0 w-44 bg-gradient-to-r from-transparent via-white/15 to-transparent pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold uppercase tracking-wider border border-white/15">
                Panel Pengajar
              </span>
              <h1 className="text-3xl font-display font-extrabold mt-3 mb-2">
                Selamat Datang, {teacherName}
              </h1>
              <p className="text-white/90 text-sm md:text-base">
                {teacherEmail ? `${teacherEmail} • ` : ""}Kelola kelas, materi pembelajaran, dan penilaian siswa PKBM.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/teacher/attendance"
                className="inline-flex items-center gap-2 px-5 py-3 bg-white text-[var(--pk-primary)] hover:bg-white/90 rounded-xl font-bold text-sm shadow-md transition-colors"
              >
                <Camera className="w-4 h-4" />
                Presensi Selfie &amp; GPS
              </Link>
              <Link
                href="/teacher/materials"
                className="px-5 py-3 bg-white/15 backdrop-blur-md hover:bg-white/25 border border-white/20 rounded-xl font-bold text-sm transition-colors"
              >
                + Buat Materi Baru
              </Link>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wide mb-1">{stat.label}</p>
                  <p className="text-3xl font-display font-extrabold text-[var(--pk-text)]">{stat.value}</p>
                </div>
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${stat.color}`}>
                  <stat.icon className="w-5 h-5" />
                </div>
              </div>
              <p className="mt-3 text-xs font-medium text-[var(--pk-muted)]">{stat.note}</p>
            </div>
          ))}
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Classes & Subjects */}
          <div className="lg:col-span-2 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--pk-primary)]" />
                Kelas &amp; Mata Pelajaran
              </h2>
              <Link href="/teacher/classes" className="text-xs font-bold text-[var(--pk-primary)] hover:underline">Lihat Semua</Link>
            </div>
            <div className="space-y-3">
              {classes.length === 0 ? (
                <p className="text-sm text-[var(--pk-muted)] py-6 text-center">
                  Belum ada penugasan kelas &amp; mapel. Hubungi Admin untuk menugaskan mata pelajaran ke akun Anda.
                </p>
              ) : (
                classes.map((cls) => (
                  <div key={cls.id} className="p-4 rounded-2xl border border-[var(--pk-border)] hover:border-[var(--pk-primary)]/40 hover:bg-[var(--pk-hover)] transition-all">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-sm text-[var(--pk-text)] truncate">
                          {cls.subject} — {cls.classGroup}
                        </h3>
                        <p className="text-xs text-[var(--pk-muted)] mt-0.5">
                          {cls.level} • {cls.students} Siswa
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 bg-emerald-100 text-emerald-800">
                        {cls.chaptersCount} BAB
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pending Submissions & Schedule */}
          <div className="space-y-6">
            <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-[var(--pk-primary)]" />
                  Tugas Terkumpul
                </h2>
                <span className="px-2.5 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-lg">{submissions.length} Baru</span>
              </div>
              <div className="space-y-3">
                {submissions.length === 0 ? (
                  <p className="text-xs text-[var(--pk-muted)] py-4 text-center">
                    Belum ada pengumpulan tugas baru.
                  </p>
                ) : (
                  submissions.map((sub, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-xl border border-[var(--pk-border)] hover:bg-[var(--pk-hover)] transition-colors">
                      <div className="w-9 h-9 rounded-xl bg-[var(--pk-hover)] text-[var(--pk-text)] flex items-center justify-center font-bold text-sm shrink-0">
                        {sub.student.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-xs text-[var(--pk-text)] truncate">{sub.title}</p>
                        <p className="text-[11px] text-[var(--pk-muted)] truncate">{sub.student} • {sub.time}</p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg shrink-0 ${sub.badge}`}>Baru</span>
                    </div>
                  ))
                )}
              </div>
              <Link
                href="/teacher/assignments"
                className="w-full mt-4 py-2.5 bg-[var(--pk-primary)] text-white rounded-xl text-xs font-bold shadow hover:bg-[var(--pk-primary-hover)] transition-colors flex items-center justify-center gap-1.5"
              >
                <CheckSquare className="w-4 h-4" />
                Nilai Sekarang
              </Link>
            </div>

            <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
              <h2 className="text-lg font-display font-bold text-[var(--pk-text)] mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-[var(--pk-primary)]" />
                Jadwal Hari Ini
              </h2>
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-emerald-800 uppercase">09:00 - 11:30 WIB</span>
                    <span className="px-2 py-0.5 bg-[var(--pk-primary)] text-white text-[10px] font-bold rounded-md animate-pulse">LIVE</span>
                  </div>
                  <h3 className="font-display font-bold text-slate-900 text-sm">Matematika Wajib Paket C</h3>
                  <p className="text-xs text-slate-600 mt-0.5">Daring (Zoom) • 35 Siswa</p>
                </div>
                <div className="p-4 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                  <span className="text-xs font-bold text-[var(--pk-muted)] uppercase">13:00 - 15:00 WIB</span>
                  <h3 className="font-display font-bold text-[var(--pk-text)] text-sm mt-1">Bahasa Indonesia Paket B</h3>
                  <p className="text-xs text-[var(--pk-muted)] mt-0.5">Tatap Muka • 42 Siswa</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Insights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: "Rata-rata Kelas", value: "86.4", icon: Award, color: "bg-purple-50 text-purple-600", trend: "+2.1" },
            { label: "Diskusi Aktif", value: "18", icon: MessageSquare, color: "bg-sky-50 text-sky-600", trend: "+5" },
            { label: "Kehadiran Minggu Ini", value: "94%", icon: TrendingUp, color: "bg-emerald-50 text-emerald-600", trend: "+1.2%" },
          ].map((ins, i) => (
            <div key={i} className="bg-[var(--pk-surface)] p-5 rounded-2xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow flex items-center gap-4">
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${ins.color}`}>
                <ins.icon className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <p className="text-xs font-bold text-[var(--pk-muted)] uppercase">{ins.label}</p>
                <p className="text-xl font-display font-extrabold text-[var(--pk-text)] mt-0.5">{ins.value}</p>
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-0.5">
                <TrendingUp className="w-3.5 h-3.5" /> {ins.trend}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Layout>
    </RoleGuard>
  );
}
