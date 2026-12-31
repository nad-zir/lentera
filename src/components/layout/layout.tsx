"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Menu, X, Bell, KeyRound, UserCog, Camera } from "lucide-react";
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
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profEmail, setProfEmail] = useState("");
  const [profName, setProfName] = useState("");
  const [profPhone, setProfPhone] = useState("");
  const [profGender, setProfGender] = useState<"" | "L" | "P">("");
  const [profBirthDate, setProfBirthDate] = useState("");
  const [profNip, setProfNip] = useState("");
  const [profTitle, setProfTitle] = useState("");
  const [profAvatar, setProfAvatar] = useState<string | null>(null);
  const [profError, setProfError] = useState<string | null>(null);
  const [profSuccess, setProfSuccess] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isPwdModalOpen, setIsPwdModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [isSavingPwd, setIsSavingPwd] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const handleAvatarUpload = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawUrl) return;
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 256;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          setProfAvatar(canvas.toDataURL("image/jpeg", 0.8));
        } else {
          setProfAvatar(rawUrl);
        }
      };
      img.onerror = () => setProfAvatar(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfError(null);
    setProfSuccess(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setProfError("Layanan autentikasi belum tersedia.");
      return;
    }

    setIsSavingProfile(true);
    try {
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setProfError("Sesi login tidak ditemukan.");
        return;
      }

      const res = await fetch("/api/portal/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: profName,
          phone: profPhone,
          gender: profGender || null,
          birthDate: profBirthDate || null,
          employeeNumber: profNip,
          title: profTitle,
          avatarKey: profAvatar,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setProfError(json.error || "Gagal menyimpan data diri.");
        return;
      }

      setUserName(profName.trim());
      setUserAvatar(profAvatar);
      localStorage.setItem("user-name", profName.trim());
      setProfSuccess("Data diri dan profil berhasil diperbarui.");
      setIsEditingProfile(false);
    } catch {
      setProfError("Terjadi kesalahan saat menyimpan profil.");
    } finally {
      setIsSavingProfile(false);
    }
  };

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
                profile?: {
                  full_name?: string;
                  email?: string;
                  role?: string;
                  phone?: string | null;
                  avatar_key?: string | null;
                };
                detail?: {
                  employeeNumber?: string;
                  gender?: string;
                  birthDate?: string;
                  title?: string;
                };
              };
              if (active && payload.profile) {
                if (payload.profile.full_name) {
                  setUserName(payload.profile.full_name);
                  setProfName(payload.profile.full_name);
                  localStorage.setItem("user-name", payload.profile.full_name);
                }
                if (payload.profile.email) {
                  setProfEmail(payload.profile.email);
                }
                if (payload.profile.role) {
                  const r = String(payload.profile.role).toLowerCase();
                  setUserRole(r);
                  localStorage.setItem("user-role", r);
                }
                if (payload.profile.avatar_key) {
                  setUserAvatar(payload.profile.avatar_key);
                  setProfAvatar(payload.profile.avatar_key);
                }
                setProfPhone(payload.profile.phone || "");
                setProfGender((payload.detail?.gender as "" | "L" | "P") || "");
                setProfBirthDate(payload.detail?.birthDate || "");
                setProfNip(payload.detail?.employeeNumber || "");
                setProfTitle(payload.detail?.title || "");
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

            {/* Identitas Pengguna (Klik untuk Edit Profil & Data Diri) */}
            <button
              type="button"
              onClick={() => {
                setProfError(null);
                setProfSuccess(null);
                setIsEditingProfile(false);
                setIsProfileModalOpen(true);
              }}
              title="Edit Data Diri & Foto Profil"
              className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-[var(--pk-hover)] transition-colors cursor-pointer"
            >
              {userAvatar ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={userAvatar}
                  alt={userName}
                  className="w-9 h-9 rounded-xl object-cover border border-[var(--pk-border)] shadow-sm shrink-0"
                />
              ) : (
                <div
                  className="w-9 h-9 rounded-xl pk-gradient-bg text-white flex items-center justify-center font-display font-bold text-xs shadow-sm shrink-0"
                  aria-hidden="true"
                >
                  {initials}
                </div>
              )}
              <div className="hidden sm:flex flex-col text-left min-w-0 max-w-[160px]">
                <span className="text-xs font-bold text-[var(--pk-text)] truncate leading-tight flex items-center gap-1">
                  <span className="truncate">{userName}</span>
                  <UserCog className="w-3 h-3 text-[var(--pk-muted)] shrink-0" />
                </span>
                <span className="text-[10px] font-semibold text-[var(--pk-primary)] truncate leading-tight mt-0.5">
                  {roleLabel}
                </span>
              </div>
            </button>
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

        {isProfileModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit Data Diri & Foto Profil"
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-[var(--pk-surface)] border border-[var(--pk-border)] rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-[var(--pk-text)] flex items-center gap-2">
                  <UserCog className="w-5 h-5 text-[var(--pk-primary)]" />
                  {isEditingProfile ? "Edit Data Diri & Foto Profil" : "Identitas & Data Diri"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--pk-muted)] hover:bg-[var(--pk-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {profError && (
                <div className="mb-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {profError}
                </div>
              )}
              {profSuccess && (
                <div className="mb-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                  {profSuccess}
                </div>
              )}
              {!isEditingProfile ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                    {profAvatar ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={profAvatar}
                        alt={profName || userName}
                        className="w-16 h-16 rounded-2xl object-cover border border-[var(--pk-border)] shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl pk-gradient-bg text-white flex items-center justify-center font-display font-bold text-lg shrink-0">
                        {getInitials(profName || userName)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[var(--pk-text)] truncate">
                        {profName || userName}
                      </p>
                      <p className="text-xs font-semibold text-[var(--pk-primary)]">
                        {roleLabel}
                      </p>
                      {profEmail && (
                        <p className="text-xs text-[var(--pk-muted)] truncate mt-0.5">
                          {profEmail}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                      <p className="text-[10px] font-bold text-[var(--pk-muted)] uppercase">Tanggal Lahir</p>
                      <p className="font-semibold text-[var(--pk-text)] mt-0.5">{profBirthDate || "Belum diisi"}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                      <p className="text-[10px] font-bold text-[var(--pk-muted)] uppercase">Jenis Kelamin</p>
                      <p className="font-semibold text-[var(--pk-text)] mt-0.5">
                        {profGender === "L" ? "Laki-laki" : profGender === "P" ? "Perempuan" : "Belum diisi"}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] col-span-2">
                      <p className="text-[10px] font-bold text-[var(--pk-muted)] uppercase">No. HP / WhatsApp</p>
                      <p className="font-semibold text-[var(--pk-text)] mt-0.5">{profPhone || "Belum diisi"}</p>
                    </div>
                    {(userRole === "teacher" || userRole === "principal") && (
                      <>
                        <div className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                          <p className="text-[10px] font-bold text-[var(--pk-muted)] uppercase">NIP / NUPTK</p>
                          <p className="font-semibold text-[var(--pk-text)] mt-0.5">{profNip || "Belum diisi"}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)]">
                          <p className="text-[10px] font-bold text-[var(--pk-muted)] uppercase">Gelar Akademik</p>
                          <p className="font-semibold text-[var(--pk-text)] mt-0.5">{profTitle || "Belum diisi"}</p>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsProfileModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfError(null);
                        setProfSuccess(null);
                        setIsEditingProfile(true);
                      }}
                      className="px-5 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Edit Data Diri
                    </button>
                  </div>
                </div>
              ) : (
              <form onSubmit={handleSaveProfile} className="space-y-4">

                <div className="flex items-center gap-4">
                  {profAvatar ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={profAvatar}
                      alt="Foto Profil"
                      className="w-16 h-16 rounded-2xl object-cover border border-[var(--pk-border)]"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl pk-gradient-bg text-white flex items-center justify-center font-display font-bold text-lg">
                      {getInitials(profName || userName)}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer">
                      <Camera className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
                      <span>Unggah Foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          handleAvatarUpload(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                    </label>
                    {profAvatar && (
                      <button
                        type="button"
                        onClick={() => setProfAvatar(null)}
                        className="px-3 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 cursor-pointer"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={profName}
                    onChange={(e) => setProfName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Tanggal Lahir
                    </label>
                    <input
                      type="date"
                      value={profBirthDate}
                      onChange={(e) => setProfBirthDate(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                      Jenis Kelamin
                    </label>
                    <select
                      value={profGender}
                      onChange={(e) => setProfGender(e.target.value as "" | "L" | "P")}
                      className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                    >
                      <option value="">Pilih...</option>
                      <option value="L">Laki-laki</option>
                      <option value="P">Perempuan</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                    No. HP / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={profPhone}
                    onChange={(e) => setProfPhone(e.target.value)}
                    placeholder="Opsional"
                    className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                  />
                </div>

                {(userRole === "teacher" || userRole === "principal") && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        NIP / NUPTK
                      </label>
                      <input
                        type="text"
                        value={profNip}
                        onChange={(e) => setProfNip(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1">
                        Gelar Akademik
                      </label>
                      <input
                        type="text"
                        value={profTitle}
                        onChange={(e) => setProfTitle(e.target.value)}
                        placeholder="Contoh: S.Pd., M.Pd."
                        className="w-full px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-sm"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="px-4 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-muted)] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="px-5 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isSavingProfile ? "Menyimpan..." : "Simpan Profil"}
                  </button>
                </div>
              </form>
              )}
            </div>
          </div>
        )}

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
