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
  Sparkles,
  UserCheck,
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
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Bento Hero Tile */}
        <div className="md:col-span-8 relative overflow-hidden pk-gradient-bg text-white rounded-3xl p-7 shadow-xl flex flex-col justify-between min-h-[210px]">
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
          </svg>
          <div className="pk-orb-float absolute -right-10 -top-12 w-64 h-64 bg-white/15 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10 flex flex-col justify-between h-full gap-4">
            <div>
              <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold uppercase tracking-wider border border-white/15">
                Panel Pengajar
              </span>
              <h1 className="text-3xl font-display font-extrabold mt-3 mb-1.5">
                Selamat Datang, {teacherName}
              </h1>
              <p className="text-white/90 text-sm">
                {teacherEmail ? `${teacherEmail} • ` : ""}Kelola kelas, materi ajar, dan evaluasi siswa PKBM.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/teacher/attendance"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-[var(--pk-primary)] hover:bg-white/90 rounded-xl font-bold text-xs shadow-md transition-colors"
              >
                <Camera className="w-4 h-4" />
                Presensi Selfie &amp; GPS
              </Link>
              <Link
                href="/teacher/materials"
                className="px-4 py-2.5 bg-white/15 backdrop-blur-md hover:bg-white/25 border border-white/20 rounded-xl font-bold text-xs transition-colors"
              >
                + Buat Materi Baru
              </Link>
              <Link
                href="/teacher/ai-generator"
                className="px-4 py-2.5 bg-white/15 backdrop-blur-md hover:bg-white/25 border border-white/20 rounded-xl font-bold text-xs transition-colors"
              >
                AI Generator
              </Link>
            </div>
          </div>
        </div>

        {/* Bento Stats 2x2 Tile */}
        <div className="md:col-span-4 grid grid-cols-2 gap-4">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-[var(--pk-surface)] p-5 rounded-3xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${stat.color}`}>
                <stat.icon className="w-4 h-4" />
              </div>
              <div className="mt-3">
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">{stat.value}</p>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase mt-0.5">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Bento Classes & Subjects Tile */}
        <div className="md:col-span-7 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[var(--pk-primary)]" />
              Kelas &amp; Mata Pelajaran Diampu
            </h2>
            <Link href="/teacher/classes" className="text-xs font-bold text-[var(--pk-primary)] hover:underline">Lihat Semua</Link>
          </div>
          {classes.length === 0 ? (
            <p className="text-sm text-[var(--pk-muted)] py-8 text-center">
              Belum ada penugasan kelas &amp; mapel. Hubungi Admin untuk menugaskan mata pelajaran ke akun Anda.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {classes.map((cls) => (
                <Link
                  key={cls.id}
                  href={`/teacher/materials?classGroup=${encodeURIComponent(cls.classGroup)}&subject=${encodeURIComponent(cls.subject)}`}
                  className="p-3.5 rounded-2xl border border-[var(--pk-border)] bg-[var(--pk-background)]/50 hover:border-[var(--pk-primary)]/40 hover:bg-[var(--pk-hover)] transition-all flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-xs text-[var(--pk-text)] truncate">
                      {cls.subject}
                    </h3>
                    <p className="text-[11px] font-semibold text-[var(--pk-primary)] mt-0.5 truncate">
                      {cls.classGroup}
                    </p>
                    <p className="text-[10px] text-[var(--pk-muted)] mt-0.5 truncate">
                      {cls.level} • {cls.students} Siswa
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 bg-emerald-100 text-emerald-800">
                    {cls.chaptersCount} BAB
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Bento Quick Actions & Submissions Tile */}
        <div className="md:col-span-5 flex flex-col gap-4">
          <div className="bg-[var(--pk-surface)] rounded-3xl p-5 border border-[var(--pk-border)] shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[var(--pk-primary)]" />
                Tugas Terkumpul
              </h2>
              <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 text-[11px] font-bold rounded-lg">{submissions.length} Baru</span>
            </div>
            <p className="text-xs text-[var(--pk-muted)] py-2 text-center">
              Belum ada pengumpulan tugas baru.
            </p>
            <Link
              href="/teacher/assignments"
              className="w-full mt-2 py-2.5 bg-[var(--pk-primary)] text-white rounded-xl text-xs font-bold shadow hover:bg-[var(--pk-primary-hover)] transition-colors flex items-center justify-center gap-1.5"
            >
              <CheckSquare className="w-4 h-4" />
              Kelola Tugas &amp; Nilai
            </Link>
          </div>

          <div className="bg-[var(--pk-surface)] rounded-3xl p-5 border border-[var(--pk-border)] shadow-sm flex-1 flex flex-col justify-between">
            <h2 className="text-base font-display font-bold text-[var(--pk-text)] mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--pk-primary)]" />
              Akses Cepat Guru
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: "BAB & TP", href: "/teacher/chapters" },
                { label: "Materi Ajar", href: "/teacher/materials" },
                { label: "Pertemuan", href: "/teacher/meetings" },
                { label: "Rekap Nilai", href: "/teacher/grades" },
              ].map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className="p-3 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] text-xs font-bold text-[var(--pk-text)] flex items-center justify-between"
                >
                  <span>{lnk.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Bento Row: 3 Varied Tiles */}
        <div className="md:col-span-4 rounded-3xl p-6 pk-gradient-bg text-white shadow-md flex flex-col justify-between space-y-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              Asisten Pengajar AI
            </span>
            <h2 className="text-lg font-display font-extrabold">Buat Materi &amp; Soal Cepat</h2>
            <p className="text-xs text-white/85 leading-relaxed">
              Hasilkan draft materi ajar berformat rapi dan bank soal evaluasi sesuai mapel serta rombel Anda.
            </p>
          </div>
          <Link
            href="/teacher/ai-generator"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[var(--pk-primary)] text-xs font-bold hover:bg-white/90 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Buka AI Generator
          </Link>
        </div>

        <div className="md:col-span-4 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-4">
          <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--pk-primary)]" />
            Alur Pembelajaran Guru
          </h2>
          <div className="space-y-2 text-xs">
            <Link href="/teacher/materials" className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] transition-colors">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">1</span>
              <span className="font-semibold text-[var(--pk-text)] truncate">Susun atau Salin Materi per BAB</span>
            </Link>
            <Link href="/teacher/assignments" className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] transition-colors">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">2</span>
              <span className="font-semibold text-[var(--pk-text)] truncate">Terbitkan Tugas &amp; Bobot Otomatis</span>
            </Link>
            <Link href="/teacher/grades" className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] transition-colors">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">3</span>
              <span className="font-semibold text-[var(--pk-text)] truncate">Evaluasi Nilai &amp; Perkembangan</span>
            </Link>
          </div>
        </div>

        <div className="md:col-span-4 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[var(--pk-primary)]" />
              Identitas Mengajar
            </h2>
            <p className="text-xs text-[var(--pk-muted)] truncate">
              {teacherEmail || "Akun Guru Terverifikasi"}
            </p>
            <div className="p-3 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] text-xs flex items-center justify-between">
              <span className="text-[var(--pk-muted)]">Total Penugasan Aktif</span>
              <span className="font-display font-extrabold text-[var(--pk-text)]">{activeClassesCount} Kelas/Mapel</span>
            </div>
          </div>
          <Link
            href="/teacher/profile"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--pk-border)] hover:border-[var(--pk-primary)] text-xs font-bold text-[var(--pk-text)]"
          >
            Perbarui Profil &amp; Password
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </Layout>
    </RoleGuard>
  );
}
