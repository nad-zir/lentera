"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
  BookOpen,
  Users,
  ArrowLeft,
  Calendar,
  KeySquare,
  User,
  Info,
  CheckCircle2,
} from "lucide-react";
import Link from "next/link";
import { AuthSplitShell } from "@/components/auth/auth-split-shell";

type Role = "teacher" | "student";

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regCode, setRegCode] = useState("");
  const [role, setRole] = useState<Role>("student");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fillDemoData = (type: "murid" | "guru") => {
    if (type === "murid") {
      setFullName("Budi Santoso");
      setBirthDate("2010-05-20");
      setEmail("budi.siswa@sekolah.id");
      setPassword("password123");
      setRegCode("PKBM2026");
      setRole("student");
    } else {
      setFullName("Siti Aminah");
      setBirthDate("1985-08-15");
      setEmail("siti.guru@sekolah.id");
      setPassword("password123");
      setRegCode("PKBM2026");
      setRole("teacher");
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      // Bypass untuk email demo/testing agar tidak error invalid email dari Supabase
      const isDemoEmail =
        email.includes("@sekolah.id") ||
        email.includes("@test.com") ||
        email.includes("@sekolah");

      if (isDemoEmail) {
        if (regCode !== "PKBM2026") {
          setError(
            "Kode Registrasi Admin tidak valid. Gunakan 'PKBM2026' untuk demo."
          );
          setIsLoading(false);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 800));
        setSuccessMessage(
          "Aktivasi Berhasil! Data terverifikasi (Demo Mode). Anda akan diarahkan ke halaman masuk."
        );
        setTimeout(() => {
          router.replace("/auth/login");
        }, 2000);
        setIsLoading(false);
        return;
      }

      // Pendaftaran nyata melalui server API (role ditentukan kode registrasi di DB, bukan browser)
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          birthDate,
          email,
          password,
          registrationCode: regCode,
        }),
      });

      const result = (await response.json()) as {
        error?: string;
        message?: string;
      };
      if (!response.ok) {
        setError(
          result.error || "Pendaftaran gagal. Periksa kembali data Anda."
        );
        setIsLoading(false);
        return;
      }

      setSuccessMessage(
        result.message ||
          "Aktivasi Berhasil! Silakan periksa email untuk konfirmasi."
      );
      setTimeout(() => {
        router.replace("/auth/login");
      }, 3000);
    } catch {
      setError("Terjadi kesalahan sistem saat mendaftar.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthSplitShell
      badgeText="Aktivasi Akun Baru"
      quoteText="“Langkah awal menuju pembelajaran mandiri yang terarah”"
      heroTitle={
        <>
          Gerbang{" "}
          <span className="font-serif italic font-semibold text-white/90">
            Aktivasi Akun
          </span>{" "}
          Belajar
        </>
      }
      heroDescription="Pastikan data diri Anda sesuai dengan identitas yang terdaftar di sekolah dan masukkan kode registrasi resmi dari Admin PKBM."
      leftExtra={
        <div className="bg-black/30 backdrop-blur-xl p-4 sm:p-5 rounded-2xl border border-white/20 shadow-2xl max-w-lg">
          <p className="text-[11px] font-bold text-[var(--pk-secondary)] uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" />
            Uji Coba Cepat (Demo Mode)
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fillDemoData("murid")}
              className="flex items-center gap-2 px-3.5 py-2 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-semibold text-white transition-all border border-white/15 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-emerald-300" />
              <span>Lengkapi Data Murid</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemoData("guru")}
              className="flex items-center gap-2 px-3.5 py-2 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-semibold text-white transition-all border border-white/15 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300" />
              <span>Lengkapi Data Guru</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="flex items-center justify-between gap-2 mb-5">
        <div>
          <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[var(--pk-primary)] mb-1">
            Registrasi Siswa &amp; Guru
          </span>
          <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight">
            Pendaftaran{" "}
            <span className="font-serif italic font-semibold text-[var(--pk-primary)]">
              Akun
            </span>
          </h1>
        </div>
        <Link
          href="/auth/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--pk-muted)] hover:text-[var(--pk-primary)] transition-colors shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Masuk
        </Link>
      </div>

      <form onSubmit={handleSignUp} className="space-y-3.5">
        <div>
          <label className="block text-[11px] font-bold text-[var(--pk-muted)] uppercase mb-1">
            Nama Lengkap
          </label>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)]" />
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium text-[var(--pk-text)] transition-all"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--pk-muted)] uppercase mb-1">
            Tanggal Lahir
          </label>
          <div className="relative">
            <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)]" />
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium text-[var(--pk-text)] transition-all"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--pk-muted)] uppercase mb-1">
            Peran Anda
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setRole("student")}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold border-2 transition-all flex items-center justify-center gap-2 cursor-pointer ${
                role === "student"
                  ? "border-[var(--pk-primary)] pk-gradient-soft text-[var(--pk-primary)]"
                  : "border-[var(--pk-border)] text-[var(--pk-muted)] hover:border-[var(--pk-primary)]/40"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Murid / Siswa
            </button>
            <button
              type="button"
              onClick={() => setRole("teacher")}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold border-2 transition-all flex items-center justify-center gap-2 cursor-pointer ${
                role === "teacher"
                  ? "border-[var(--pk-primary)] pk-gradient-soft text-[var(--pk-primary)]"
                  : "border-[var(--pk-border)] text-[var(--pk-muted)] hover:border-[var(--pk-primary)]/40"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Guru / Pengajar
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--pk-muted)] uppercase mb-1">
            Email Baru
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)]" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama.lengkap@sekolah.id"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium text-[var(--pk-text)] transition-all"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--pk-muted)] uppercase mb-1">
            Password
          </label>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--pk-muted)]" />
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full pl-10 pr-11 py-2.5 rounded-xl border-2 border-[var(--pk-border)] bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-medium text-[var(--pk-text)] transition-all"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={
                showPassword ? "Sembunyikan password" : "Tampilkan password"
              }
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--pk-muted)] cursor-pointer"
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
          <label className="text-[11px] font-bold text-[var(--pk-text)] flex items-center gap-1.5 uppercase tracking-wider mb-1">
            <KeySquare className="w-3.5 h-3.5 text-[var(--pk-primary)]" />
            Kode Registrasi Admin
          </label>
          <input
            type="text"
            value={regCode}
            onChange={(e) => setRegCode(e.target.value)}
            placeholder="Contoh: PKBM2026"
            className="w-full px-4 py-2.5 rounded-xl border-2 border-[var(--pk-primary)]/40 bg-[var(--pk-background)] focus:bg-[var(--pk-surface)] focus:outline-none focus:border-[var(--pk-primary)] text-sm font-bold text-[var(--pk-text)] transition-all uppercase placeholder:normal-case placeholder:font-medium text-center"
            required
          />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-xs font-semibold text-center">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 text-xs font-semibold text-center flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full pk-gradient-bg hover:opacity-95 text-white font-display font-bold py-3.5 rounded-xl shadow-lg active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2.5 text-sm cursor-pointer"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memverifikasi...</span>
            </>
          ) : (
            <>
              <UserPlus className="w-4 h-4" />
              <span>Aktifkan Akun Sekarang</span>
            </>
          )}
        </button>
      </form>
    </AuthSplitShell>
  );
}
