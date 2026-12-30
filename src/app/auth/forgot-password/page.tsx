"use client";

import { useState } from "react";
import { Mail, Loader2, ArrowLeft, KeyRound, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { AuthSplitShell } from "@/components/auth/auth-split-shell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError(
        "Konfigurasi Supabase belum lengkap. Lengkapi .env.local untuk mengirim email reset password."
      );
      setIsLoading(false);
      return;
    }

    try {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });

      if (error) {
        setError(error.message);
        return;
      }
      setSent(true);
    } catch {
      setError("Terjadi kesalahan sistem. Coba lagi.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthSplitShell
      badgeText="Pemulihan Akses Akun"
      quoteText="“Keamanan akun belajar tetap terjaga setiap saat”"
      heroTitle={
        <>
          Lupa{" "}
          <span className="font-serif italic font-semibold text-white/90">
            Password
          </span>{" "}
          Akun Anda?
        </>
      }
      heroDescription="Masukkan alamat email yang terdaftar di SIAKAD PKBM. Kami akan mengirimkan tautan pemulihan untuk mengatur ulang password Anda."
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
          Reset{" "}
          <span className="font-serif italic font-semibold text-[var(--pk-primary)]">
            Password
          </span>
        </h1>
        <p className="text-[var(--pk-muted)] text-xs sm:text-sm font-medium mt-1">
          Kami kirim tautan pemulihan ke email terdaftar Anda
        </p>
      </div>

      {sent ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
          <p className="text-sm font-bold text-[var(--pk-text)] mb-1">
            Email terkirim!
          </p>
          <p className="text-xs text-[var(--pk-muted)] leading-relaxed">
            Bila <span className="font-semibold text-[var(--pk-text)]">{email}</span> terdaftar, Anda akan menerima email berisi tautan untuk mengatur ulang password.
          </p>
        </div>
      ) : (
        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--pk-muted)] uppercase tracking-wider mb-1.5">
              Email Terdaftar
            </label>
            <div className="relative group">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)] group-focus-within:text-[var(--pk-primary)] transition-colors" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@sekolah.id"
                className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium text-[var(--pk-text)] transition-all"
                required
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
                <span>Mengirim...</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>Kirim Tautan Reset</span>
              </>
            )}
          </button>
        </form>
      )}

      <div className="mt-6 pt-5 border-t border-[var(--pk-border)] text-center">
        <p className="text-xs text-[var(--pk-muted)] font-medium">
          Ingat password Anda?{" "}
          <Link
            href="/auth/login"
            className="text-[var(--pk-primary)] font-bold hover:underline"
          >
            Masuk di sini
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}