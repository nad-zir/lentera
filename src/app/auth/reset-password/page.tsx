"use client";

import { useState, useEffect } from "react";
import {
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { validatePassword } from "@/lib/validation/auth";
import { AuthSplitShell } from "@/components/auth/auth-split-shell";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsCheckingSession(false);
      setHasRecoverySession(false);
      return;
    }

    let active = true;
    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setHasRecoverySession(Boolean(data.session));
      setIsCheckingSession(false);
    });

    const { data: listener } = client.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        if (event === "PASSWORD_RECOVERY" || session) {
          setHasRecoverySession(Boolean(session));
        }
        setIsCheckingSession(false);
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) {
      setError(passwordCheck.error);
      return;
    }

    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Konfigurasi Supabase belum tersedia di environment ini.");
      return;
    }

    setIsLoading(true);
    try {
      const { error: updateError } = await client.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        router.replace("/auth/login");
      }, 2500);
    } catch {
      setError("Terjadi kesalahan saat memperbarui password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthSplitShell
      badgeText="Atur Ulang Password"
      quoteText="“Lindungi akun belajar dengan kata sandi yang kuat”"
      heroTitle={
        <>
          Buat{" "}
          <span className="font-serif italic font-semibold text-white/90">
            Password Baru
          </span>{" "}
          Anda
        </>
      }
      heroDescription="Gunakan minimal 8 karakter dengan kombinasi huruf dan angka agar akun SIAKAD PKBM Anda tetap aman."
    >
      <div className="mb-6">
        <Link
          href="/auth/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--pk-muted)] hover:text-[var(--pk-primary)] mb-3 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Masuk</span>
        </Link>
        <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight">
          Password{" "}
          <span className="font-serif italic font-semibold text-[var(--pk-primary)]">
            Baru
          </span>
        </h1>
        <p className="text-[var(--pk-muted)] text-xs sm:text-sm font-medium mt-1">
          Masukkan password baru untuk akun PKBM Anda.
        </p>
      </div>

      {!isSupabaseConfigured() ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-[var(--pk-text)] space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm text-amber-600">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span>Supabase belum dikonfigurasi</span>
          </div>
          <p className="text-xs text-[var(--pk-muted)] leading-relaxed">
            Atur <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> pada file{" "}
            <code>.env.local</code> agar tautan reset password dapat diverifikasi.
          </p>
        </div>
      ) : isCheckingSession ? (
        <div className="flex items-center justify-center py-8 gap-2 text-sm text-[var(--pk-muted)]">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--pk-primary)]" />
          <span>Memeriksa tautan pemulihan...</span>
        </div>
      ) : success ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
          <p className="text-sm font-bold text-[var(--pk-text)] mb-1">
            Password berhasil diperbarui!
          </p>
          <p className="text-xs text-[var(--pk-muted)]">
            Mengalihkan ke halaman masuk...
          </p>
        </div>
      ) : !hasRecoverySession ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-red-600 space-y-3">
          <p className="text-sm font-bold">
            Tautan reset tidak valid atau kedaluwarsa
          </p>
          <p className="text-xs leading-relaxed">
            Silakan buka tautan pemulihan terbaru dari email Anda, atau ajukan
            ulang di halaman{" "}
            <Link
              href="/auth/forgot-password"
              className="underline font-bold"
            >
              Lupa Password
            </Link>
            .
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider mb-1">
              Password Baru
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)]" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full pl-10 pr-12 py-3 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium text-[var(--pk-text)]"
                required
                minLength={8}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={
                  showPassword ? "Sembunyikan password" : "Tampilkan password"
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--pk-muted)] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider mb-1">
              Konfirmasi Password Baru
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)]" />
              <input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium text-[var(--pk-text)]"
                required
                minLength={8}
              />
            </div>
          </div>

          {error && (
            <p className="text-center text-xs font-semibold text-red-600 bg-red-500/10 border border-red-500/30 rounded-xl py-2.5 px-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full pk-gradient-bg hover:opacity-95 text-white font-display font-bold py-3.5 rounded-xl shadow-lg active:scale-[0.98] transition-all disabled:opacity-70 flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <span>Simpan Password Baru</span>
            )}
          </button>
        </form>
      )}
    </AuthSplitShell>
  );
}
