"use client";

import {
  DEFAULT_BRANDING_ASSETS,
  type BrandingAssetType,
} from "@/lib/validation/branding";

export interface BrandingAssetOverride {
  assetType: BrandingAssetType;
  storageProvider: "repo_default" | "cloudflare_r2";
  objectKey: string;
  previewUrl: string;
  positionX?: number; // 0..100 (%)
  positionY?: number; // 0..100 (%)
  scale?: number; // 100..180 (%)
  version: number;
  uploadedBy: string;
  uploadedAt: string;
  mimeType: string;
  fileSizeBytes: number;
}

const BRANDING_STORAGE_KEY = "hpw:e-learning:branding-assets:v1";

export function loadBrandingOverrides(): Partial<
  Record<BrandingAssetType, BrandingAssetOverride>
> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(BRANDING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Partial<Record<BrandingAssetType, BrandingAssetOverride>>)
      : {};
  } catch {
    return {};
  }
}

export function saveBrandingOverrides(
  map: Partial<Record<BrandingAssetType, BrandingAssetOverride>>
): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: true };
  try {
    window.localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event("hpw-branding-updated"));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        "Penyimpanan browser penuh. Coba gunakan gambar dengan ukuran lebih kecil.",
    };
  }
}

export function getResolvedBrandingAsset(assetType: BrandingAssetType): {
  url: string;
  positionX: number;
  positionY: number;
  scale: number;
} {
  const overrides = loadBrandingOverrides();
  const active = overrides[assetType];
  if (active?.previewUrl) {
    return {
      url: active.previewUrl,
      positionX: typeof active.positionX === "number" ? active.positionX : 50,
      positionY: typeof active.positionY === "number" ? active.positionY : 50,
      scale: typeof active.scale === "number" ? active.scale : 100,
    };
  }
  return {
    url: DEFAULT_BRANDING_ASSETS[assetType].defaultUrl,
    positionX: 50,
    positionY: 50,
    scale: 100,
  };
}

export function getResolvedBrandingUrl(assetType: BrandingAssetType): string {
  return getResolvedBrandingAsset(assetType).url;
}
