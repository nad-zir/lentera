"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, Eye, EyeOff, Loader2, UserCheck, Palette } from "lucide-react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useTheme } from "@/lib/theme/theme-provider";
import { startSingleBrowserSession } from "@/lib/auth/session-manager";
import { AuthSplitShell } from "@/components/auth/auth-split-shell";
import { isValidRole, getDashboardPathForRole } from "@/lib/validation/auth";

export default function LoginPage() {
  const router = useRouter();
  const { updateUser, theme, setTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reason = new URLSearchParams(window.location.search).get("reason");
    if (reason === "timeout") {
      setSessionNotice(
        "Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 90 menit. Silakan login kembali."
      );
    } else if (reason === "switched") {
      setSessionNotice(
        "Akun aktif pada browser ini telah berganti. Silakan lanjutkan dengan satu akun aktif."
      );
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Konfigurasi Supabase belum lengkap. Lengkapi .env.local terlebih dahulu.");
      setIsLoading(false);
      return;
    }

    try {
      // Pastikan hanya 1 akun aktif di browser ini sebelum login akun baru
      try {
        await client.auth.signOut();
      } catch {
        // Abaikan jika belum ada sesi
      }
      const { error, data } = await client.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setError(error.message);
        setIsLoading(false);
        return;
      }

      if (data?.user) {
        const { data: profile } = await client
          .from("profiles")
          .select("full_name, role, is_active")
          .eq("id", data.user.id)
          .maybeSingle();

        if (profile && !profile.is_active) {
          await client.auth.signOut();
          setError("Akun Anda sedang dinonaktifkan. Hubungi administrator.");
          setIsLoading(false);
          return;
        }

        const resolvedRole =
          profile && isValidRole(profile.role) ? profile.role : "student";
        const resolvedName =
          profile?.full_name ||
          (typeof data.user.user_metadata?.full_name === "string"
            ? data.user.user_metadata.full_name
            : "") ||
          data.user.email ||
          "Pengguna";

        startSingleBrowserSession(data.user.id, resolvedRole, resolvedName);
        updateUser(data.user.id);
        router.replace(getDashboardPathForRole(resolvedRole));
      }
    } catch {
      setError("Terjadi kesalahan sistem.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthSplitShell
      badgeText="E-Learning & SIAKAD Terpadu"
      quoteText="“Belajar tanpa batas ruang dan waktu”"
      heroTitle={
        <>
          Platform Belajar &{" "}
          <span className="font-serif italic font-semibold text-white/90">
            Manajemen Digital
          </span>{" "}
          Sekolah
        </>
      }
      heroDescription="Sistem terpadu untuk pembelajaran Paket A, B, dan C, pengelolaan BAB & Tujuan Pembelajaran, jadwal pertemuan, hingga evaluasi akademik."
    >
      <div className="mb-7">
        <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[var(--pk-primary)] mb-1.5">
          Portal Akses SIAKAD
        </span>
        <h1 className="text-3xl font-display font-extrabold text-[var(--pk-text)] tracking-tight">
          Masuk ke{" "}
          <span className="font-serif italic font-semibold text-[var(--pk-primary)]">
            Akun
          </span>
        </h1>
        <p className="text-[var(--pk-muted)] text-xs sm:text-sm font-medium mt-1">
          Masukkan kredensial Anda untuk melanjutkan sesi belajar
        </p>
      </div>

      {sessionNotice && (
        <div className="mb-4 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 text-xs font-semibold">
          {sessionNotice}
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider mb-1.5">
            Email / Akun
          </label>
          <div className="relative group">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)] group-focus-within:text-[var(--pk-primary)] transition-colors" />
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@sekolah"
              className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] transition-all font-medium text-[var(--pk-text)] text-sm"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider mb-1.5">
            Password
          </label>
          <div className="relative group">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)] group-focus-within:text-[var(--pk-primary)] transition-colors" />
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-10 pr-12 py-3 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] transition-all font-medium text-[var(--pk-text)] text-sm"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg hover:bg-[var(--pk-hover)] text-[var(--pk-muted)] transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-1">
          <label className="flex items-center gap-2 cursor-pointer group">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-[var(--pk-border)] text-[var(--pk-primary)] focus:ring-[var(--pk-primary)]"
            />
            <span className="text-[var(--pk-muted)] font-medium group-hover:text-[var(--pk-text)]">
              Ingat saya
            </span>
          </label>
          <Link
            href="/auth/forgot-password"
            className="text-[var(--pk-primary)] font-bold hover:underline"
          >
            Lupa password?
          </Link>
        </div>

        {error && (
          <p className="text-center text-xs font-semibold text-red-600 bg-red-500/10 border border-red-500/30 rounded-xl py-2.5 px-3">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full pk-gradient-bg hover:opacity-95 text-white font-display font-bold text-base py-3.5 rounded-xl shadow-lg active:scale-[0.98] transition-all disabled:opacity-70 disabled:pointer-events-none flex items-center justify-center gap-2 cursor-pointer"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Memproses...</span>
            </>
          ) : (
            <>
              <UserCheck className="w-5 h-5" />
              <span>Masuk Aplikasi</span>
            </>
          )}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-[var(--pk-border)] text-center">
        <p className="text-xs text-[var(--pk-muted)] font-medium">
          Belum memiliki akun?{" "}
          <Link
            href="/auth/signup"
            className="text-[var(--pk-primary)] font-bold hover:underline"
          >
            Daftar sekarang
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}