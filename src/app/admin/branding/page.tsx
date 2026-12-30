"use client";

import { useState, useEffect, useRef } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  DEFAULT_BRANDING_ASSETS,
  generateSafeBrandingObjectKey,
  validateBrandingUpload,
  type BrandingAssetType,
} from "@/lib/validation/branding";
import {
  loadBrandingOverrides,
  saveBrandingOverrides,
  type BrandingAssetOverride,
} from "@/lib/storage/branding-store";
import {
  Image as ImageIcon,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Shield,
  Palette,
  Move,
} from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin"];
const ASSET_TYPES: BrandingAssetType[] = [
  "logo",
  "login_illustration",
  "dashboard_banner",
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Gagal membaca berkas."));
    };
    reader.onerror = () => reject(new Error("Gagal membaca berkas."));
    reader.readAsDataURL(file);
  });
}

async function optimizeBrandingImage(
  file: File,
  assetType: BrandingAssetType
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  const rawUrl = await readFileAsDataUrl(file);
  if (file.type === "image/svg+xml") {
    return { dataUrl: rawUrl, mimeType: file.type, sizeBytes: file.size };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxWidth = assetType === "logo" ? 512 : 1400;
      const maxHeight = assetType === "logo" ? 512 : 900;
      let { width, height } = img;

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ dataUrl: rawUrl, mimeType: file.type, sizeBytes: file.size });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = file.type === "image/png" ? "image/png" : "image/webp";
      const optimized = canvas.toDataURL(outputMime, 0.85);
      resolve({
        dataUrl: optimized,
        mimeType: outputMime,
        sizeBytes: Math.round((optimized.length * 3) / 4),
      });
    };
    img.onerror = () => {
      resolve({ dataUrl: rawUrl, mimeType: file.type, sizeBytes: file.size });
    };
    img.src = rawUrl;
  });
}

export default function AdminBrandingPage() {
  const [overrides, setOverrides] = useState<
    Partial<Record<BrandingAssetType, BrandingAssetOverride>>
  >({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const draggingRef = useRef<{
    assetType: BrandingAssetType;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    setOverrides(loadBrandingOverrides());
  }, []);

  const handleUpload = async (
    assetType: BrandingAssetType,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError(null);
    setNotice(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const check = validateBrandingUpload(file.type, file.size);
    if (!check.ok) {
      setError(`${DEFAULT_BRANDING_ASSETS[assetType].label}: ${check.error}`);
      return;
    }

    try {
      const optimized = await optimizeBrandingImage(file, assetType);
      const prev = overrides[assetType];
      const nextVersion = (prev?.version || 0) + 1;
      const uploader =
        (typeof window !== "undefined" &&
          window.localStorage.getItem("user-name")) ||
        "Admin PKBM";

      const newOverride: BrandingAssetOverride = {
        assetType,
        storageProvider: "cloudflare_r2",
        objectKey: generateSafeBrandingObjectKey(assetType, check.data.ext),
        previewUrl: optimized.dataUrl,
        positionX: 50,
        positionY: 50,
        scale: 100,
        version: nextVersion,
        uploadedBy: uploader,
        uploadedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
        mimeType: optimized.mimeType,
        fileSizeBytes: optimized.sizeBytes,
      };

      const nextMap = { ...overrides, [assetType]: newOverride };
      const saveRes = saveBrandingOverrides(nextMap);
      if (!saveRes.ok) {
        setError(saveRes.error || "Gagal menyimpan gambar branding.");
        return;
      }

      setOverrides(nextMap);
      setNotice(
        `${DEFAULT_BRANDING_ASSETS[assetType].label} berhasil diperbarui & disesuaikan ukurannya otomatis (versi #${nextVersion}).`
      );
    } catch {
      setError("Gagal memproses berkas gambar.");
    }
  };

  const updateFraming = (
    assetType: BrandingAssetType,
    patch: Partial<Pick<BrandingAssetOverride, "positionX" | "positionY" | "scale">>
  ) => {
    const existing = overrides[assetType];
    if (!existing) return;
    const nextOverride = { ...existing, ...patch };
    const nextMap = { ...overrides, [assetType]: nextOverride };
    setOverrides(nextMap);
    saveBrandingOverrides(nextMap);
  };

  const handlePointerDown = (
    assetType: BrandingAssetType,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const ov = overrides[assetType];
    if (!ov) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      assetType,
      startX: e.clientX,
      startY: e.clientY,
      origX: ov.positionX ?? 50,
      origY: ov.positionY ?? 50,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startX) * 0.35;
    const dy = (e.clientY - drag.startY) * 0.35;
    const nextX = Math.max(0, Math.min(100, Math.round(drag.origX - dx)));
    const nextY = Math.max(0, Math.min(100, Math.round(drag.origY - dy)));
    updateFraming(drag.assetType, { positionX: nextX, positionY: nextY });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleRestoreDefault = (assetType: BrandingAssetType) => {
    setError(null);
    const nextMap = { ...overrides };
    delete nextMap[assetType];
    const saveRes = saveBrandingOverrides(nextMap);
    if (!saveRes.ok) {
      setError(saveRes.error || "Gagal mengembalikan ke default.");
      return;
    }
    setOverrides(nextMap);
    setNotice(
      `${DEFAULT_BRANDING_ASSETS[assetType].label} dikembalikan ke aset bawaan repository.`
    );
  };

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <ImageIcon className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Branding Sekolah &amp; Penyimpanan R2
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Gambar besar disesuaikan otomatis agar pas. Setelah mengganti gambar, Anda dapat menyeret area pratinjau untuk mengatur posisi atau zoom.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 text-xs font-bold shrink-0">
              <Shield className="w-4 h-4" />
              Aset Default Terlindungi
            </span>
          </div>

          {/* Pemisahan Tema Personal */}
          <div className="p-4 rounded-2xl bg-[var(--pk-surface)] border border-[var(--pk-border)] flex items-start gap-3 text-xs text-[var(--pk-muted)]">
            <Palette className="w-5 h-5 text-[var(--pk-primary)] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[var(--pk-text)]">
                Tema warna personal tetap menjadi hak masing-masing pengguna
              </p>
              <p className="mt-0.5">
                Mengganti logo atau ilustrasi branding sekolah tidak akan mengubah tema warna personal yang sudah dipilih guru maupun siswa di browser mereka.
              </p>
            </div>
          </div>

          {notice && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {notice}
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {ASSET_TYPES.map((assetType) => {
              const info = DEFAULT_BRANDING_ASSETS[assetType];
              const override = overrides[assetType];
              const previewSrc = override?.previewUrl || info.defaultUrl;
              const posX = override?.positionX ?? 50;
              const posY = override?.positionY ?? 50;
              const scale = override?.scale ?? 100;

              return (
                <div
                  key={assetType}
                  className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
                          {info.label}
                        </h2>
                        <p className="text-xs text-[var(--pk-muted)] mt-0.5">
                          {info.description}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          override
                            ? "bg-blue-500/15 text-blue-600"
                            : "bg-emerald-500/15 text-emerald-600"
                        }`}
                      >
                        {override ? `Override v${override.version}` : "Default"}
                      </span>
                    </div>

                    <div
                      onPointerDown={(e) => handlePointerDown(assetType, e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      title={
                        override
                          ? "Seret untuk menyesuaikan posisi gambar"
                          : undefined
                      }
                      className={`h-44 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] flex items-center justify-center overflow-hidden relative select-none ${
                        override ? "cursor-grab active:cursor-grabbing" : "p-3"
                      }`}
                    >
                      {previewSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={previewSrc}
                          alt={info.label}
                          draggable={false}
                          style={
                            override
                              ? {
                                  objectPosition: `${posX}% ${posY}%`,
                                  transform: `scale(${scale / 100})`,
                                }
                              : undefined
                          }
                          className={
                            override
                              ? assetType === "logo"
                                ? "w-full h-full object-contain transition-transform duration-75"
                                : "w-full h-full object-cover transition-transform duration-75"
                              : "max-h-full max-w-full object-contain rounded-lg"
                          }
                        />
                      ) : (
                        <div className="w-full h-full rounded-lg pk-gradient-bg flex items-center justify-center text-white text-xs font-bold">
                          Gradasi Bawaan Tema
                        </div>
                      )}
                      {override && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-semibold inline-flex items-center gap-1 pointer-events-none">
                          <Move className="w-3 h-3" />
                          Seret posisi
                        </span>
                      )}
                    </div>

                    {override && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold text-[var(--pk-muted)]">
                          <span>Perbesar / Zoom</span>
                          <span>{scale}%</span>
                        </div>
                        <input
                          type="range"
                          min={100}
                          max={180}
                          step={5}
                          aria-label={`Zoom ${info.label}`}
                          value={scale}
                          onChange={(e) =>
                            updateFraming(assetType, {
                              scale: Number(e.target.value),
                            })
                          }
                          className="w-full accent-[var(--pk-primary)] cursor-pointer"
                        />
                      </div>
                    )}

                    <div className="text-[11px] text-[var(--pk-muted)] space-y-0.5">
                      <p>Penyesuaian otomatis: {info.recommendedSize}</p>
                      {override ? (
                        <p className="truncate">
                          Diunggah oleh <strong>{override.uploadedBy}</strong> ({override.uploadedAt})
                        </p>
                      ) : (
                        <p>Menggunakan aset bawaan repository.</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--pk-border)]">
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Ganti Gambar
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => handleUpload(assetType, e)}
                      />
                    </label>
                    {override && (
                      <button
                        type="button"
                        onClick={() => handleRestoreDefault(assetType)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--pk-border)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Default
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Layout>
    </RoleGuard>
  );
}
