"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Menu, X, Bell, KeyRound } from "lucide-react";
import { useTheme } from "@/lib/theme/theme-provider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { clearBrowserSession } from "@/lib/auth/session-manager";
import { Sidebar } from "./sidebar";

interface LayoutProps {
  children: React.ReactNode;
}

function getRoleLabel(role: string): string {
  if (role === "admin") return "Administrator";
  if (role === "principal") return "Kepala Sekolah";
  if (role === "teacher") return "Guru";
  if (role === "student") return "Murid";
  return "Pengguna";
}

function getDefaultNameForRole(role: string): string {
  if (role === "admin") return "Admin PKBM";
  if (role === "principal") return "Kepala Sekolah PKBM";
  if (role === "teacher") return "Guru PKBM";
  if (role === "student") return "Murid PKBM";
  return "Pengguna";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export function Layout({ children }: LayoutProps) {
  const pathname = usePathname();
  const { userId, updateUser, getSidebarStorageKey } = useTheme();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState<string>("");
  const [userName, setUserName] = useState<string>("Pengguna");
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isPwdModalOpen, setIsPwdModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [isSavingPwd, setIsSavingPwd] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(null);

    if (newPassword.length < 8) {
      setPwdError("Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError("Konfirmasi password tidak cocok.");
      return;
    }

    const client = getSupabaseBrowserClient();
    if (!client) {
      setPwdError("Layanan autentikasi belum tersedia.");
      return;
    }

    setIsSavingPwd(true);
    try {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        setPwdError(error.message || "Gagal memperbarui password.");
      } else {
        setPwdSuccess("Password berhasil diperbarui.");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch {
      setPwdError("Terjadi kesalahan saat mengganti password.");
    } finally {
      setIsSavingPwd(false);
    }
  };

  useEffect(() => {
    let active = true;

    async function loadUserContext() {
      try {
        const auth = localStorage.getItem("user-authenticated") === "true";
        const storedRole = (localStorage.getItem("user-role") || "").toLowerCase();
        const storedName = localStorage.getItem("user-name");

        if (active) {
          setIsAuthenticated(auth);
          setUserRole(storedRole);
          setUserName(storedName?.trim() || getDefaultNameForRole(storedRole));

          const storedCollapsed = localStorage.getItem(getSidebarStorageKey(userId));
          setIsCollapsed(storedCollapsed === "true");
        }

        const client = getSupabaseBrowserClient();
        if (client) {
          const { data: sessionData } = await client.auth.getSession();
          const token = sessionData.session?.access_token;
          if (token) {
            const res = await fetch("/api/portal/me", {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
              const payload = (await res.json()) as {
                profile?: { full_name?: string; role?: string };
              };
              if (active && payload.profile) {
                if (payload.profile.full_name) {
                  setUserName(payload.profile.full_name);
                  localStorage.setItem("user-name", payload.profile.full_name);
                }
                if (payload.profile.role) {
                  const r = String(payload.profile.role).toLowerCase();
                  setUserRole(r);
                  localStorage.setItem("user-role", r);
                }
                setIsAuthenticated(true);
              }
            }
          }
        }
      } catch {
        if (active) {
          setIsAuthenticated(false);
          setUserRole("");
          setUserName("Pengguna");
        }
      }
    }

    loadUserContext();
    return () => {
      active = false;
    };
  }, [getSidebarStorageKey, userId]);

  useEffect(() => {
    if (!isNotifOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsNotifOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isNotifOpen]);

  const handleSetCollapsed = (collapsed: boolean) => {
    setIsCollapsed(collapsed);
    try {
      localStorage.setItem(getSidebarStorageKey(userId), String(collapsed));
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  };

  const handleLogout = async () => {
    try {
      const client = getSupabaseBrowserClient();
      if (client) {
        await client.auth.signOut();
      }
    } catch {
      // Abaikan jika signOut gagal saat mode demo/offline
    }
    clearBrowserSession();
    updateUser("guest");
    window.location.href = "/auth/login";
  };

  const roleLabel = getRoleLabel(userRole);
  const initials = getInitials(userName);

  return (
    <div className="min-h-screen flex bg-[var(--pk-background)] text-[var(--pk-text)] transition-colors duration-200">
      {/* Sidebar desktop tanpa overflow-y-auto agar tombol ciutkan tidak terpotong atau memicu scrollbar horizontal */}
      <div
        className={`hidden md:block sticky top-0 h-screen shrink-0 z-30 transition-all duration-300 ${
          isCollapsed ? "w-20" : "w-64"
        }`}
      >
        <Sidebar
          isCollapsed={isCollapsed}
          setIsCollapsed={handleSetCollapsed}
          isAuthenticated={isAuthenticated}
          onLogout={handleLogout}
        />
      </div>

      {/* Main container */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0 relative">
        {/* Mobile Sidebar Overlay */}
        {isSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden bg-black/50 backdrop-blur-sm">
            <div className="w-64 h-full bg-[var(--pk-surface)] shadow-xl animate-in slide-in-from-left duration-300 flex flex-col">
              <div className="p-4 border-b border-[var(--pk-border)] flex items-center justify-between shrink-0">
                <span className="font-bold text-[var(--pk-text)]">SIAKAD PKBM</span>
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="p-2 rounded-md text-[var(--pk-muted)] hover:bg-[var(--pk-hover)] hover:text-[var(--pk-text)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <Sidebar
                  isCollapsed={false}
                  setIsCollapsed={() => {}}
                  isAuthenticated={isAuthenticated}
                  onLogout={handleLogout}
                />
              </div>
            </div>
          </div>
        )}

        {/* Top Header */}
        <header className="h-16 border-b border-[var(--pk-border)] bg-[var(--pk-surface)]/95 backdrop-blur-md sticky top-0 z-20 px-4 md:px-8 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Buka menu navigasi"
              className="md:hidden p-2 rounded-md text-[var(--pk-muted)] hover:bg-[var(--pk-hover)] hover:text-[var(--pk-text)] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base md:text-lg font-bold text-[var(--pk-text)] truncate">
              E-Learning PKBM Hasta Parama Widya
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Tombol Notifikasi */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                aria-label="Notifikasi"
                aria-expanded={isNotifOpen}
                title="Notifikasi"
                className="relative p-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-muted)] hover:text-[var(--pk-primary)] hover:border-[var(--pk-primary)] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
              </button>

              {isNotifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[var(--pk-border)] bg-[var(--pk-surface)] shadow-xl p-4 z-50">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-[var(--pk-text)] uppercase tracking-wider">
                      Notifikasi
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsNotifOpen(false)}
                      className="text-[11px] font-semibold text-[var(--pk-muted)] hover:text-[var(--pk-text)] cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] p-4 text-center">
                    <Bell className="w-6 h-6 text-[var(--pk-muted)] mx-auto mb-2 opacity-60" />
                    <p className="text-xs font-semibold text-[var(--pk-text)]">
                      Belum ada notifikasi baru
                    </p>
                    <p className="text-[11px] text-[var(--pk-muted)] mt-1">
                      Pemberitahuan tugas, jadwal, dan pengumuman akan tampil di sini.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Tombol Ganti Password */}
            <button
              type="button"
              onClick={() => {
                setPwdError(null);
                setPwdSuccess(null);
                setNewPassword("");
                setConfirmPassword("");
                setIsPwdModalOpen(true);
              }}
              title="Ganti Password"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
              <span className="hidden md:inline">Ganti Password</span>
            </button>

            <div className="w-px h-7 bg-[var(--pk-border)] hidden sm:block" />

            {/* Identitas Pengguna (Nama & Role) */}
            <div className="flex items-center gap-2.5 pl-1">
              <div
                className="w-9 h-9 rounded-xl pk-gradient-bg text-white flex items-center justify-center font-display font-bold text-xs shadow-sm shrink-0"
                aria-hidden="true"
              >
                {initials}
              </div>
              <div className="hidden sm:flex flex-col text-left min-w-0 max-w-[160px]">
                <span className="text-xs font-bold text-[var(--pk-text)] truncate leading-tight">
                  {userName}
                </span>
                <span className="text-[10px] font-semibold text-[var(--pk-primary)] truncate leading-tight mt-0.5">
                  {roleLabel}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 pt-6 px-4 pb-6 md:p-8 bg-[var(--pk-background)] scroll-smooth">
          <div key={pathname} className="w-full">
            {children}
          </div>
        </main>

        {/* Footer */}
        <footer className="py-4 px-6 border-t border-[var(--pk-border)] text-center text-xs text-[var(--pk-muted)] bg-[var(--pk-surface)]">
          &copy; 2026 PKBM Hasta Parama Widya. All rights reserved.
        </footer>

        {isPwdModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ganti Password"
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-md w-full p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-[var(--pk-text)] flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[var(--pk-primary)]" />
                  Ganti Password Akun
                </h3>
                <button
                  type="button"
                  onClick={() => setIsPwdModalOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--pk-muted)] hover:bg-[var(--pk-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleChangePassword} className="space-y-4">
                {pwdError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                    {pwdError}
                  </div>
                )}
                {pwdSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                    {pwdSuccess}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    Password Baru
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    Konfirmasi Password Baru
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsPwdModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPwd}
                    className="px-5 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isSavingPwd ? "Menyimpan..." : "Simpan Password"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
