"use client";
import { useState, useEffect } from "react";
import {
  Home,
  Shield,
  BookOpen,
  Users,
  LogOut,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Book,
  FileText,
  BarChart,
  Calendar,
  Palette,
  RotateCcw,
  Layers,
  Video,
  Sparkles,
  Image as ImageIcon,
  Database,
  Camera,
} from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useTheme, type Theme, type FontSize } from "@/lib/theme/theme-provider";
import { getResolvedBrandingAsset } from "@/lib/storage/branding-store";

interface SidebarProps {
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  isAuthenticated: boolean;
  onLogout: () => void;
}

const THEME_OPTIONS: { id: Theme; label: string; swatchClass: string }[] = [
  { id: "school-green", label: "School Green", swatchClass: "bg-gradient-to-br from-emerald-800 to-emerald-500" },
  { id: "ocean-blue", label: "Ocean Blue", swatchClass: "bg-gradient-to-br from-blue-900 to-sky-500" },
  { id: "sage-olive", label: "Sage Olive", swatchClass: "bg-gradient-to-br from-emerald-950 to-lime-700" },
  { id: "rose", label: "Rose", swatchClass: "bg-gradient-to-br from-rose-700 to-rose-400" },
  { id: "sunset", label: "Sunset Amber", swatchClass: "bg-gradient-to-br from-orange-700 to-amber-400" },
  { id: "teal-aurora", label: "Teal Aurora", swatchClass: "bg-gradient-to-br from-teal-700 to-cyan-400" },
  { id: "midnight-navy", label: "Midnight Navy", swatchClass: "bg-gradient-to-br from-slate-900 to-sky-800" },
  { id: "dark", label: "Dark Emerald", swatchClass: "bg-gradient-to-br from-slate-800 to-emerald-600 border-slate-400/60" },
];

const FONT_SIZE_OPTIONS: { id: FontSize; label: string; title: string }[] = [
  { id: "sm", label: "A-", title: "Ukuran font kecil" },
  { id: "md", label: "A", title: "Ukuran font normal" },
  { id: "lg", label: "A+", title: "Ukuran font besar" },
];

export function Sidebar({ isCollapsed, setIsCollapsed, isAuthenticated, onLogout }: SidebarProps) {
  const pathname = usePathname();
  const { theme, setTheme, resetTheme, fontSize, setFontSize } = useTheme();
  const [role, setRole] = useState<string>("");
  const [logoUrl, setLogoUrl] = useState("/images/logo-pkbm.webp");

  // Ambil role dari localStorage dan sinkronkan logo branding aktif
  useEffect(() => {
    try {
      const storedRole = localStorage.getItem("user-role");
      setRole(storedRole || "student");
    } catch {
      setRole("student");
    }

    const syncLogo = () => {
      setLogoUrl(getResolvedBrandingAsset("logo").url);
    };
    syncLogo();
    window.addEventListener("hpw-branding-updated", syncLogo);
    return () => window.removeEventListener("hpw-branding-updated", syncLogo);
  }, []);

  // Menu beranda saja, fungsi mengikuti role
  const getNavItems = (userRole: string) => {
    const homeHref =
      userRole === "admin"
        ? "/admin"
        : userRole === "principal"
        ? "/principal"
        : userRole === "teacher"
        ? "/teacher"
        : userRole === "student"
        ? "/student"
        : "/";
    const navItems = [
      { label: "Beranda", href: homeHref, icon: Home, roles: ["admin", "principal", "teacher", "student"] },
    ];

    if (userRole === "admin") {
      navItems.push(
        { label: "Kelola Pengguna", href: "/admin/users", icon: Users, roles: ["admin"] },
        { label: "Kelola Guru", href: "/admin/teachers", icon: BookOpen, roles: ["admin"] },
        { label: "Kelola Murid", href: "/admin/students", icon: Users, roles: ["admin"] },
        { label: "Kelas & Rombel", href: "/admin/classes", icon: LayoutDashboard, roles: ["admin"] },
        { label: "Mata Pelajaran", href: "/admin/subjects", icon: Book, roles: ["admin"] },
        { label: "Presensi Guru", href: "/admin/attendance", icon: Camera, roles: ["admin"] },
        { label: "Pertemuan", href: "/admin/meetings", icon: Video, roles: ["admin"] },
        { label: "Tahun Ajaran", href: "/admin/settings/academic", icon: Calendar, roles: ["admin"] },
        { label: "Pengaturan Sekolah", href: "/admin/settings", icon: Shield, roles: ["admin"] },
        { label: "Branding Sekolah", href: "/admin/branding", icon: ImageIcon, roles: ["admin"] },
        { label: "AI & API Gemini", href: "/admin/ai-settings", icon: Sparkles, roles: ["admin"] },
        { label: "Backup & Restore", href: "/admin/backup", icon: Database, roles: ["admin"] },
        { label: "Laporan", href: "/admin/reports", icon: BarChart, roles: ["admin"] }
      );
    } else if (userRole === "principal") {
      navItems.push(
        { label: "Presensi Guru", href: "/admin/attendance", icon: Camera, roles: ["principal"] },
        { label: "Laporan", href: "/admin/reports", icon: BarChart, roles: ["principal"] },
        { label: "Data Guru", href: "/admin/teachers", icon: BookOpen, roles: ["principal"] },
        { label: "Data Murid", href: "/admin/students", icon: Users, roles: ["principal"] },
        { label: "Kelas & Rombel", href: "/admin/classes", icon: LayoutDashboard, roles: ["principal"] },
        { label: "Mata Pelajaran", href: "/admin/subjects", icon: Book, roles: ["principal"] },
        { label: "Pertemuan", href: "/admin/meetings", icon: Video, roles: ["principal"] },
        { label: "Tahun Ajaran", href: "/admin/settings/academic", icon: Calendar, roles: ["principal"] }
      );
    } else if (userRole === "teacher") {
      navItems.push(
        { label: "Presensi", href: "/teacher/attendance", icon: Camera, roles: ["teacher"] },
        { label: "Kelas Saya", href: "/teacher/classes", icon: LayoutDashboard, roles: ["teacher"] },
        { label: "BAB & TP", href: "/teacher/chapters", icon: Layers, roles: ["teacher"] },
        { label: "Tugas", href: "/teacher/assignments", icon: FileText, roles: ["teacher"] },
        { label: "AI Generator", href: "/teacher/ai-generator", icon: Sparkles, roles: ["teacher"] },
        { label: "Pertemuan", href: "/teacher/meetings", icon: Video, roles: ["teacher"] },
        { label: "Nilai", href: "/teacher/grades", icon: BarChart, roles: ["teacher"] }
      );
    } else if (userRole === "student") {
      navItems.push(
        { label: "Kelas Saya", href: "/student/classes", icon: LayoutDashboard, roles: ["student"] },
        { label: "Tugas Saya", href: "/student/assignments", icon: FileText, roles: ["student"] },
        { label: "Pertemuan", href: "/student/meetings", icon: Video, roles: ["student"] },
        { label: "Nilai Saya", href: "/student/grades", icon: BarChart, roles: ["student"] }
      );
    }
    return navItems;
  };

  const navItems = getNavItems(role).filter(item => item.roles.includes(role));

  return (
    <div
      className={`flex flex-col h-full bg-[var(--pk-surface)] text-[var(--pk-text)] select-none border-r border-[var(--pk-border)] transition-all duration-300 relative ${
        isCollapsed ? "w-20" : "w-64"
      }`}
    >
      {/* Brand Header */}
      <div
        className={`p-4 border-b border-[var(--pk-border)] flex items-center gap-3 relative h-20 shrink-0 ${
          isCollapsed ? "justify-center" : ""
        }`}
      >
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0 rounded-xl bg-white p-1 border border-[var(--pk-border)] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt="Logo Sekolah"
            className="w-full h-full object-contain"
          />
        </div>
        {!isCollapsed && (
          <div className="min-w-0">
            <h2 className="font-bold text-base tracking-tight text-[var(--pk-text)] truncate">
              SIAKAD PKBM
            </h2>
          </div>
        )}
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={isCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
          title={isCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
          className="absolute -right-3 top-7 w-6 h-6 bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-full flex items-center justify-center text-[var(--pk-muted)] hover:text-[var(--pk-primary)] hover:border-[var(--pk-primary)] shadow-sm z-50 hidden md:flex cursor-pointer transition-colors"
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigasi */}
      <div className="flex-1 min-h-0 px-3 py-5 space-y-1.5 overflow-y-auto overflow-x-hidden">
        {!isCollapsed && (
          <p className="text-[10px] font-bold text-[var(--pk-muted)] uppercase tracking-widest px-3 mb-3">
            MENU UTAMA
          </p>
        )}
        {navItems.map((item) => {
          const Icon = item.icon;
          const isHomeItem = item.label === "Beranda";
          const hasMoreSpecificMatch = navItems.some(
            (other) =>
              other.href !== item.href &&
              other.href.startsWith(item.href + "/") &&
              (pathname === other.href || pathname.startsWith(other.href + "/"))
          );
          const isActive = isHomeItem
            ? pathname === "/" ||
              pathname === "/admin" ||
              pathname === "/principal" ||
              pathname === "/teacher" ||
              pathname === "/student"
            : !hasMoreSpecificMatch &&
              (pathname === item.href ||
                pathname.startsWith(item.href + "/") ||
                (item.href === "/teacher/classes" && pathname.startsWith("/teacher/materials")) ||
                (item.href === "/student/classes" && pathname.startsWith("/student/materials")));
          return (
            <Link
              key={item.href}
              href={item.href}
              title={isCollapsed ? item.label : undefined}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${
                isActive
                  ? "pk-gradient-bg text-white shadow-md"
                  : "text-[var(--pk-muted)] hover:bg-[var(--pk-hover)] hover:text-[var(--pk-text)] hover:translate-x-0.5"
              } ${isCollapsed ? "justify-center" : ""}`}
            >
              <Icon
                className={`w-5 h-5 shrink-0 transition-transform duration-200 group-active:scale-90 ${
                  isActive
                    ? "text-white"
                    : "text-[var(--pk-muted)] group-hover:text-[var(--pk-primary)]"
                }`}
              />
              {!isCollapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </div>

      {/* Kontrol Tema & Ukuran Font — disembunyikan saat sidebar diciutkan */}
      {!isCollapsed && (
        <div className="px-4 py-3 border-t border-[var(--pk-border)] space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--pk-muted)] uppercase tracking-widest">
              <Palette className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
              Tampilan
            </span>
            <button
              type="button"
              onClick={resetTheme}
              title="Reset ke tema & font default"
              aria-label="Reset ke tema dan font default"
              className="flex items-center gap-1 text-[10px] font-semibold text-[var(--pk-muted)] hover:text-[var(--pk-primary)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          {/* Pilihan Warna Tema */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[var(--pk-muted)]">Warna Tema</p>
            <div className="grid grid-cols-4 gap-2.5">
              {THEME_OPTIONS.map((opt) => {
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    title={opt.label}
                    aria-label={`Pilih tema ${opt.label}`}
                    aria-pressed={isSelected}
                    className={`w-7 h-7 rounded-full ${opt.swatchClass} transition-transform hover:scale-110 cursor-pointer border border-black/15 ${
                      isSelected
                        ? "ring-2 ring-offset-2 ring-[var(--pk-primary)] ring-offset-[var(--pk-surface)] scale-110"
                        : "opacity-85 hover:opacity-100"
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Pilihan Ukuran Font */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[var(--pk-muted)]">Ukuran Font</p>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
              {FONT_SIZE_OPTIONS.map((opt) => {
                const isSelected = fontSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFontSize(opt.id)}
                    title={opt.title}
                    aria-label={opt.title}
                    aria-pressed={isSelected}
                    className={`py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? "pk-gradient-bg text-white shadow-sm"
                        : "text-[var(--pk-muted)] hover:text-[var(--pk-text)] hover:bg-[var(--pk-hover)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className={`p-3 border-t border-[var(--pk-border)] space-y-2 shrink-0 ${isCollapsed ? "items-center" : ""}`}>
        {isAuthenticated && (
          <button
            type="button"
            onClick={onLogout}
            title={isCollapsed ? "Keluar Sesi" : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-red-500 hover:bg-red-500/10 transition-all group cursor-pointer ${
              isCollapsed ? "justify-center" : ""
            }`}
          >
            <LogOut className="w-5 h-5 shrink-0 group-hover:translate-x-1 transition-transform" />
            {!isCollapsed && <span>Keluar Sesi</span>}
          </button>
        )}
        {!isCollapsed && (
          <div className="px-3 pt-1 text-[10px] text-[var(--pk-muted)]">
            <p className="font-bold uppercase tracking-widest mb-0.5 opacity-70">Peran Aktif</p>
            <p className="capitalize text-[var(--pk-primary)] font-bold">
              {role === "teacher" ? "Guru" : role === "admin" ? "Administrator" : "Murid"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}