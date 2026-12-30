"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { fetchAdminMasterData } from "@/lib/supabase/admin-fetch";
import { Users, Shield, BookOpen, Folder, ClipboardList, ArrowRight, TrendingUp, Activity } from "lucide-react";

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
                Panel Administrasi
              </span>
              <h1 className="text-3xl font-display font-extrabold mt-3 mb-2">Dashboard Admin</h1>
              <p className="text-white/90 text-sm md:text-base">
                Kelola data master, pengguna, kelas, dan laporan akademik sekolah.
              </p>
            </div>
            <Link
              href="/admin/users"
              className="px-5 py-3 bg-white/15 backdrop-blur-md hover:bg-white/25 border border-white/20 rounded-xl font-bold text-sm transition-colors"
            >
              + Tambah Data
            </Link>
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
              <div className="mt-3 flex items-center gap-1.5 text-xs font-bold">
                <span className="text-emerald-600 flex items-center gap-0.5">
                  <TrendingUp className="w-3.5 h-3.5" /> {stat.trend}
                </span>
                <span className="text-[var(--pk-muted)] font-medium">vs bulan lalu</span>
              </div>
            </div>
          ))}
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Activity */}
          <div className="lg:col-span-2 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                <Activity className="w-5 h-5 text-[var(--pk-primary)]" />
                Aktivitas Terbaru
              </h2>
              <Link href="/admin/reports" className="text-xs font-bold text-[var(--pk-primary)] hover:underline">Lihat Semua</Link>
            </div>
            <div className="space-y-3">
              {activities.map((act) => (
                <div key={act.id} className="flex items-center gap-4 p-3 rounded-xl border border-[var(--pk-border)] hover:bg-[var(--pk-hover)] transition-colors">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-[var(--pk-primary)] flex items-center justify-center font-bold text-sm shrink-0">
                    {act.type.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-[var(--pk-text)]">{act.title}</p>
                    <p className="text-xs text-[var(--pk-muted)]">{act.time}</p>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 bg-[var(--pk-hover)] text-[var(--pk-muted)] rounded-lg uppercase">{act.type}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Admin Menu */}
          <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
            <h2 className="text-lg font-display font-bold text-[var(--pk-text)] mb-4">Menu Administrasi</h2>
            <div className="space-y-2">
              {[
                { label: "Data Pengguna", href: "/admin/users" },
                { label: "Data Siswa", href: "/admin/students" },
                { label: "Data Guru", href: "/admin/teachers" },
                { label: "Mata Pelajaran", href: "/admin/subjects" },
                { label: "Tahun Ajaran", href: "/admin/settings/academic" },
                { label: "Backup & Restore", href: "/admin/backup" },
              ].map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="w-full py-3 px-4 rounded-xl text-left text-sm font-bold text-[var(--pk-text)] hover:bg-[var(--pk-hover)] hover:text-[var(--pk-primary)] transition-colors flex items-center justify-between group border border-transparent hover:border-[var(--pk-border)]"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-4 h-4 text-[var(--pk-muted)] group-hover:text-[var(--pk-primary)] group-hover:translate-x-1 transition-all" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Layout>
    </RoleGuard>
  );
}
