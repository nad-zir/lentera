import type { ValidationResult } from "./auth";

export type BrandingAssetType =
  | "logo"
  | "login_illustration"
  | "dashboard_banner";

export const BRANDING_MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB (dikompres otomatis sebelum disimpan)

export const ALLOWED_BRANDING_MIME_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

export const DEFAULT_BRANDING_ASSETS: Record<
  BrandingAssetType,
  { label: string; description: string; defaultUrl: string; recommendedSize: string }
> = {
  logo: {
    label: "Logo Sekolah",
    description: "Ditampilkan di sidebar, halaman login, dan header cetak.",
    defaultUrl: "/images/logo-pkbm.webp",
    recommendedSize: "256x256 px (PNG/WebP/SVG)",
  },
  login_illustration: {
    label: "Ilustrasi Halaman Login",
    description: "Gambar utama pada panel kiri halaman masuk/daftar.",
    defaultUrl: "/images/login-illustration.png",
    recommendedSize: "1200x900 px (PNG/WebP/JPG)",
  },
  dashboard_banner: {
    label: "Banner Dashboard",
    description: "Opsional: gambar latar tambahan pada hero banner dashboard.",
    defaultUrl: "",
    recommendedSize: "1400x360 px (PNG/WebP/JPG)",
  },
};

export function isValidBrandingAssetType(
  value: unknown
): value is BrandingAssetType {
  return (
    value === "logo" ||
    value === "login_illustration" ||
    value === "dashboard_banner"
  );
}

export function validateBrandingUpload(
  mimeType: string,
  sizeBytes: number
): ValidationResult<{ ext: string }> {
  const ext = ALLOWED_BRANDING_MIME_TYPES[mimeType.toLowerCase()];
  if (!ext) {
    return {
      ok: false,
      error:
        "Format gambar tidak didukung. Gunakan PNG, JPG, WebP, atau SVG.",
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, error: "Berkas gambar kosong atau rusak." };
  }
  if (sizeBytes > BRANDING_MAX_FILE_BYTES) {
    return {
      ok: false,
      error: "Ukuran berkas melebihi batas maksimal 15 MB.",
    };
  }
  return { ok: true, data: { ext } };
}

export function generateSafeBrandingObjectKey(
  assetType: BrandingAssetType,
  ext: string
): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `branding/${assetType}/${Date.now()}-${randomPart}.${ext}`;
}
