"use client";

import { useState, useEffect } from "react";
import { getResolvedBrandingAsset } from "@/lib/storage/branding-store";

interface AuthSplitShellProps {
  badgeText?: string;
  quoteText: string;
  heroTitle: React.ReactNode;
  heroDescription: string;
  leftExtra?: React.ReactNode;
  children: React.ReactNode;
}

export function AuthSplitShell({
  badgeText = "E-Learning & SIAKAD Terpadu",
  quoteText,
  heroTitle,
  heroDescription,
  leftExtra,
  children,
}: AuthSplitShellProps) {
  const [illustration, setIllustration] = useState({
    url: "/images/login-illustration.png",
    positionX: 50,
    positionY: 50,
    scale: 105,
  });
  const [logoUrl, setLogoUrl] = useState("/images/logo-pkbm.webp");

  useEffect(() => {
    const sync = () => {
      const ill = getResolvedBrandingAsset("login_illustration");
      setIllustration({
        url: ill.url,
        positionX: ill.positionX,
        positionY: ill.positionY,
        scale: ill.scale,
      });
      setLogoUrl(getResolvedBrandingAsset("logo").url);
    };
    sync();
    window.addEventListener("hpw-branding-updated", sync);
    return () => window.removeEventListener("hpw-branding-updated", sync);
  }, []);

  return (
    <div className="min-h-screen lg:h-screen w-full flex flex-col lg:flex-row bg-[var(--pk-background)] text-[var(--pk-text)] overflow-x-hidden lg:overflow-hidden transition-colors duration-300">
      {/* Kisi Gambar & Ornamen Kiri (70% pada desktop) — mengikuti tema browser */}
      <div className="relative w-full lg:w-[70%] min-h-[320px] lg:h-full overflow-hidden pk-gradient-bg flex flex-col justify-between p-8 md:p-12 lg:p-14">
        <div className="absolute inset-0 z-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={illustration.url}
            alt="Ilustrasi PKBM Hasta Parama Widya"
            style={{
              objectPosition: `${illustration.positionX}% ${illustration.positionY}%`,
              transform: `scale(${illustration.scale / 100})`,
            }}
            className="w-full h-full object-cover opacity-90"
          />
        </div>
        {/* Vignette lembut agar gambar latar tetap terlihat jelas namun teks tetap kontras */}
        <div className="absolute inset-0 z-0 pk-gradient-bg opacity-35 mix-blend-multiply" />
        <div className="absolute inset-0 z-0 bg-gradient-to-r from-black/75 via-black/40 to-black/15" />

        {/* Ornamen Kontur Abstrak Artistik & Orb Animasi */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 600"
          fill="none"
          className="absolute inset-0 w-full h-full z-0 pointer-events-none"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M-80 120 C 120 40, 260 240, 480 150 C 640 85, 740 190, 880 90"
            stroke="white"
            strokeWidth="1.5"
          />
          <path
            d="M-60 260 C 140 180, 320 380, 540 270 C 690 195, 770 310, 880 230"
            stroke="white"
            strokeWidth="1"
            strokeDasharray="8 6"
          />
          <path
            d="M-40 430 C 180 350, 360 520, 610 410 C 740 350, 800 440, 900 390"
            stroke="var(--pk-secondary)"
            strokeWidth="1.6"
          />
          <circle cx="620" cy="140" r="95" stroke="white" strokeWidth="1" />
          <circle cx="620" cy="140" r="140" stroke="white" strokeWidth="0.7" strokeOpacity="0.6" />
        </svg>
        {/* Animasi orb yang lebih smooth */}
        <div
          className="pk-orb-float absolute -top-20 -left-16 w-80 h-80 rounded-full bg-white/5 blur-3xl pointer-events-none"
        />
        <div
          className="pk-orb-float-reverse absolute bottom-12 right-24 w-72 h-72 rounded-full bg-[var(--pk-secondary)]/20 blur-3xl pointer-events-none"
        />
        {/* Pembatas lengkung organic dengan warna sesuai tema */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 900"
          preserveAspectRatio="none"
          className="hidden lg:block absolute top-0 right-0 h-full w-24 text-[var(--pk-surface)] z-20 pointer-events-none transition-colors duration-300"
        >
          <path
            fill="currentColor"
            d="M120,0 L120,900 L18,900 C78,700 4,520 58,310 C98,155 48,55 18,0 Z"
          />
        </svg>

        {/* Header Brand */}
        <div className="relative z-10 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5">
            <div className="relative w-12 h-12 bg-white rounded-2xl p-1.5 shadow-xl shrink-0 ring-4 ring-white/15 overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoUrl}
                alt="Logo PKBM"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="text-white font-display font-bold text-lg leading-tight tracking-tight">
                PKBM Hasta Parama Widya
              </p>
              <p className="font-serif italic text-white/85 text-xs tracking-wide">
                Lentera Ilmu &amp; Kemandirian Belajar
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white uppercase tracking-widest">
            <span className="w-2 h-2 rounded-full bg-[var(--pk-secondary)] animate-pulse" />
            {badgeText}
          </span>
        </div>

        {/* Tipografi Ekspresif + Konten Tambahan Kiri */}
        <div className="relative z-10 max-w-2xl space-y-6 my-8 lg:my-0 pr-0 lg:pr-16">
          <div className="space-y-3">
            <p className="font-serif italic text-[var(--pk-secondary)] text-lg md:text-xl tracking-wide drop-shadow-sm">
              {quoteText}
            </p>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-display font-extrabold text-white leading-[1.12] tracking-tight drop-shadow-md">
              {heroTitle}
            </h2>
            <p className="text-white/90 text-sm md:text-base leading-relaxed max-w-xl">
              {heroDescription}
            </p>
          </div>
          {leftExtra}
        </div>

        <div className="relative z-10 hidden lg:flex items-center gap-6 text-xs text-white/80 font-medium">
          <span>&copy; 2026 PKBM Hasta Parama Widya</span>
          <span>•</span>
          <span>Paket A • Paket B • Paket C</span>
        </div>
      </div>

      {/* Kisi Form Kanan (30% pada desktop) */}
      <div className="relative w-full lg:w-[30%] lg:min-w-[400px] lg:h-full bg-[var(--pk-surface)] text-[var(--pk-text)] flex flex-col justify-center px-6 py-9 sm:px-9 lg:px-8 overflow-y-auto overflow-x-hidden transition-colors duration-300">
        <div className="relative z-10 w-full max-w-md mx-auto">{children}</div>
      </div>
    </div>
  );
}