"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { fetchAdminMasterData } from "@/lib/supabase/admin-fetch";
import { Users, Shield, BookOpen, Folder, ClipboardList, ArrowRight, TrendingUp, Activity, Sparkles, CheckCircle2, Layers } from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin"];

interface OverviewResponse {
  stats: {
    students: number;
    teachers: number;
    classes: number;
    subjects: number;
  };
  activities: { id: string; title: string; time: string; type: string }[];
}

export default function AdminDashboard() {
  const [overview, setOverview] = useState<OverviewResponse>({
    stats: { students: 0, teachers: 0, classes: 0, subjects: 0 },
    activities: [],
  });

  useEffect(() => {
    let active = true;
    fetchAdminMasterData<OverviewResponse>("overview").then((data) => {
      if (active && data) setOverview(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const stats = [
    { label: "Total Siswa", value: String(overview.stats.students), icon: Users, trend: "Aktif", color: "bg-emerald-50 text-emerald-600" },
    { label: "Total Guru", value: String(overview.stats.teachers), icon: Shield, trend: "Aktif", color: "bg-blue-50 text-blue-600" },
    { label: "Total Kelas", value: String(overview.stats.classes), icon: Folder, trend: "Rombel", color: "bg-amber-50 text-amber-600" },
    { label: "Total Mapel", value: String(overview.stats.subjects), icon: ClipboardList, trend: "Mapel", color: "bg-purple-50 text-purple-600" },
  ];

  const activities = overview.activities;

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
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
          <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 h-full">
            <div>
              <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold uppercase tracking-wider border border-white/15">
                Panel Administrasi
              </span>
              <h1 className="text-3xl font-display font-extrabold mt-3 mb-2">Dashboard Admin</h1>
              <p className="text-white/90 text-sm max-w-xl">
                Kelola data master, pengguna, kelas, presensi guru, dan laporan akademik PKBM.
              </p>
            </div>
            <Link
              href="/admin/users"
              className="px-5 py-2.5 bg-white text-[var(--pk-primary)] hover:bg-white/90 rounded-xl font-bold text-sm shadow-md transition-colors shrink-0"
            >
              + Kelola Akun
            </Link>
          </div>
        </div>

        {/* Bento Quick Stats 2x2 Tile */}
        <div className="md:col-span-4 grid grid-cols-2 gap-4">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-[var(--pk-surface)] p-5 rounded-3xl border border-[var(--pk-border)] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${stat.color}`}>
                  <stat.icon className="w-4 h-4" />
                </div>
                <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                  <TrendingUp className="w-3 h-3" /> {stat.trend}
                </span>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-display font-extrabold text-[var(--pk-text)]">{stat.value}</p>
                <p className="text-[11px] font-bold text-[var(--pk-muted)] uppercase tracking-wide mt-0.5">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Bento Recent Activity Tile */}
        <div className="md:col-span-7 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
              <Activity className="w-5 h-5 text-[var(--pk-primary)]" />
              Aktivitas Terbaru
            </h2>
            <Link href="/admin/reports" className="text-xs font-bold text-[var(--pk-primary)] hover:underline">Lihat Semua</Link>
          </div>
          <div className="space-y-2.5">
            {activities.length === 0 ? (
              <p className="text-xs text-[var(--pk-muted)] py-6 text-center">Belum ada aktivitas tercatat.</p>
            ) : (
              activities.map((act) => (
                <div key={act.id} className="flex items-center gap-3.5 p-3 rounded-2xl border border-[var(--pk-border)] hover:bg-[var(--pk-hover)] transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-[var(--pk-primary)] flex items-center justify-center font-bold text-xs shrink-0">
                    {act.type.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-xs text-[var(--pk-text)] truncate">{act.title}</p>
                    <p className="text-[11px] text-[var(--pk-muted)]">{act.time}</p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-[var(--pk-hover)] text-[var(--pk-muted)] rounded-lg uppercase">{act.type}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bento Admin Menu Tile */}
        <div className="md:col-span-5 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
          <h2 className="text-lg font-display font-bold text-[var(--pk-text)] mb-4">Pintasan Administrasi</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              { label: "Data Pengguna", href: "/admin/users" },
              { label: "Data Siswa", href: "/admin/students" },
              { label: "Data Guru", href: "/admin/teachers" },
              { label: "Mata Pelajaran", href: "/admin/subjects" },
              { label: "Presensi Guru", href: "/admin/attendance" },
              { label: "Pengaturan AI", href: "/admin/ai-settings" },
              { label: "Tahun Ajaran", href: "/admin/settings/academic" },
              { label: "Backup & Restore", href: "/admin/backup" },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="py-3 px-3.5 rounded-2xl text-xs font-bold text-[var(--pk-text)] bg-[var(--pk-background)] hover:bg-[var(--pk-hover)] hover:text-[var(--pk-primary)] transition-colors flex items-center justify-between group border border-[var(--pk-border)]"
              >
                <span className="truncate">{item.label}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--pk-muted)] group-hover:text-[var(--pk-primary)] group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            ))}
          </div>
        </div>

        {/* Bottom Bento Row: 3 Varied Tiles */}
        <div className="md:col-span-4 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--pk-primary)]" />
              Rasio &amp; Kapasitas
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700">Live</span>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="text-[var(--pk-muted)] font-medium">Rasio Siswa : Guru</span>
              <span className="font-display font-extrabold text-[var(--pk-text)]">
                {overview.stats.teachers > 0
                  ? `${Math.round(overview.stats.students / overview.stats.teachers)} : 1`
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              <span className="text-[var(--pk-muted)] font-medium">Rata-rata Siswa / Rombel</span>
              <span className="font-display font-extrabold text-[var(--pk-text)]">
                {overview.stats.classes > 0
                  ? `${Math.round(overview.stats.students / overview.stats.classes)} Siswa`
                  : "—"}
              </span>
            </div>
          </div>
        </div>

        <div className="md:col-span-4 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-4">
          <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[var(--pk-primary)]" />
            Alur Operasional Admin
          </h2>
          <div className="space-y-2 text-xs">
            <Link href="/admin/users" className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] transition-colors">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">1</span>
              <span className="font-semibold text-[var(--pk-text)] truncate">Kelola Akun &amp; Kode Daftar</span>
            </Link>
            <Link href="/admin/teachers" className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] transition-colors">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">2</span>
              <span className="font-semibold text-[var(--pk-text)] truncate">Plotting Guru, Mapel &amp; Rombel</span>
            </Link>
            <Link href="/admin/attendance" className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] hover:border-[var(--pk-primary)] transition-colors">
              <span className="w-5 h-5 rounded-full bg-[var(--pk-primary)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">3</span>
              <span className="font-semibold text-[var(--pk-text)] truncate">Rekap Presensi &amp; Log AI Guru</span>
            </Link>
          </div>
        </div>

        <div className="md:col-span-4 rounded-3xl p-6 pk-gradient-bg text-white shadow-md flex flex-col justify-between space-y-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              Sistem &amp; Keamanan
            </span>
            <h2 className="text-lg font-display font-extrabold">Kendali AI &amp; Backup</h2>
            <p className="text-xs text-white/85 leading-relaxed">
              Pantau kuota Gemini AI, riwayat generasi guru, serta cadangkan data terenkripsi secara berkala.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/ai-settings" className="px-3.5 py-2 rounded-xl bg-white text-[var(--pk-primary)] text-xs font-bold hover:bg-white/90 transition-colors">
              Pengaturan AI
            </Link>
            <Link href="/admin/backup" className="px-3.5 py-2 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold hover:bg-white/25 transition-colors">
              Backup Data
            </Link>
          </div>
        </div>
      </div>
    </Layout>
    </RoleGuard>
  );
}
