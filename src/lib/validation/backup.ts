import type { ValidationResult } from "./auth";

export const BACKUP_SCHEMA_VERSION = "1.0";

export interface BackupManifest {
  appName: "SIAKAD-PKBM";
  schemaVersion: string;
  createdAt: string;
  createdBy: string;
  encrypted: boolean;
  encryptionAlg: string;
  checksumSha256: string;
  recordCounts: Record<string, number>;
}

export interface BackupBundle {
  manifest: BackupManifest;
  data?: Record<string, unknown[]>;
  encryptedPayload?: {
    ciphertext: string;
    iv: string;
    authTag: string;
  };
}

export function validateBackupBundleStructure(
  raw: unknown
): ValidationResult<BackupBundle> {
  if (!raw || typeof raw !== "object") {
    return {
      ok: false,
      error: "Format berkas backup tidak valid (bukan objek JSON).",
    };
  }

  const candidate = raw as Partial<BackupBundle>;
  const m = candidate.manifest;
  if (!m || typeof m !== "object") {
    return { ok: false, error: "Manifest backup tidak ditemukan." };
  }

  if (m.appName !== "SIAKAD-PKBM") {
    return {
      ok: false,
      error: "Berkas backup bukan berasal dari SIAKAD-PKBM.",
    };
  }

  if (m.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versi schema tidak kompatibel (ditemukan ${String(
        m.schemaVersion
      )}, dibutuhkan ${BACKUP_SCHEMA_VERSION}).`,
    };
  }

  if (!m.checksumSha256 || typeof m.checksumSha256 !== "string") {
    return { ok: false, error: "Checksum SHA-256 tidak ditemukan pada manifest." };
  }

  if (!candidate.data && !candidate.encryptedPayload) {
    return {
      ok: false,
      error: "Isi data backup maupun payload terenkripsi tidak ditemukan.",
    };
  }

  return { ok: true, data: candidate as BackupBundle };
}
