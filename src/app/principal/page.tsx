"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  Users,
  Shield,
  Folder,
  ClipboardList,
  ArrowRight,
  Camera,
  BarChart,
  Lock,
} from "lucide-react";

const PRINCIPAL_ROLES: UserRole[] = ["principal"];

export default function PrincipalDashboard() {
  const [overview, setOverview] = useState({ students: 0, teachers: 0, classes: 0, subjects: 0 });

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
        overview?: { students: number; teachers: number; classes: number; subjects: number };
      };
      if (active && payload.overview) setOverview(payload.overview);
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const stats = [
    { label: "Total Siswa", value: String(overview.students), icon: Users, color: "bg-emerald-50 text-emerald-600" },
    { label: "Total Guru", value: String(overview.teachers), icon: Shield, color: "bg-blue-50 text-blue-600" },
    { label: "Total Kelas", value: String(overview.classes), icon: Folder, color: "bg-amber-50 text-amber-600" },
    { label: "Total Mapel", value: String(overview.subjects), icon: ClipboardList, color: "bg-purple-50 text-purple-600" },
  ];

  const monitoringLinks = [
    { label: "Rekap Presensi Guru", href: "/admin/attendance" },
    { label: "Laporan Akademik", href: "/admin/reports" },
    { label: "Data Guru & Penugasan", href: "/admin/teachers" },
    { label: "Data Siswa", href: "/admin/students" },
    { label: "Kelas & Rombel", href: "/admin/classes" },
    { label: "Jadwal Pertemuan", href: "/admin/meetings" },
  ];

  return (
    <RoleGuard allowedRoles={PRINCIPAL_ROLES}>
      <Layout>
        <div className="space-y-6">
          {/* Hero Banner */}
          <div className="relative overflow-hidden pk-gradient-bg text-white rounded-3xl p-8 shadow-xl">
            <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold uppercase tracking-wider border border-white/15">
                  Panel Kepala Sekolah
                </span>
                <h1 className="text-3xl font-display font-extrabold mt-3 mb-2">
                  Dashboard Kepala Sekolah
                </h1>
                <p className="text-white/90 text-sm md:text-base">
                  Pantau presensi guru, laporan akademik, data siswa/guru, dan aktivitas pembelajaran PKBM.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/admin/attendance"
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-[var(--pk-primary)] rounded-xl font-bold text-sm shadow-md"
                >
                  <Camera className="w-4 h-4" />
                  Pantau Presensi Guru
                </Link>
                <Link
                  href="/admin/reports"
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/15 border border-white/20 rounded-xl font-bold text-sm"
                >
                  <BarChart className="w-4 h-4" />
                  Laporan Akademik
                </Link>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm flex items-start justify-between"
              >
                <div>
                  <p className="text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    {stat.label}
                  </p>
                  <p className="text-3xl font-display font-extrabold text-[var(--pk-text)]">
                    {stat.value}
                  </p>
                </div>
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${stat.color}`}>
                  <stat.icon className="w-5 h-5" />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm space-y-3">
              <h2 className="text-lg font-display font-bold text-[var(--pk-text)]">
                Batasan Hak Akses Kepala Sekolah
              </h2>
              <div className="p-4 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)] flex items-start gap-3 text-xs text-[var(--pk-muted)]">
                <Lock className="w-5 h-5 text-[var(--pk-primary)] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Peran <strong>Kepala Sekolah</strong> memiliki akses monitoring akademik penuh (presensi guru, laporan statistik, data siswa/guru, kelas, mapel, dan jadwal pertemuan), namun tidak memiliki akses ke pengaturan teknis sistem seperti <em>Kelola Akun Pengguna</em>, <em>API Key AI</em>, <em>Branding</em>, maupun <em>Backup &amp; Restore</em>.
                </p>
              </div>
            </div>

            <div className="bg-[var(--pk-surface)] rounded-3xl p-6 border border-[var(--pk-border)] shadow-sm">
              <h2 className="text-lg font-display font-bold text-[var(--pk-text)] mb-4">
                Menu Monitoring
              </h2>
              <div className="space-y-2">
                {monitoringLinks.map((item) => (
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
