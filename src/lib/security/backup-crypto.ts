import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

function deriveEncryptionKey(passphrase?: string): Buffer {
  const secret =
    passphrase?.trim() ||
    process.env.BACKUP_ENCRYPTION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "hpw-pkbm-local-backup-key";
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

export function computeSha256Hex(payload: string): string {
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

export function encryptBackupPayload(
  plainJson: string,
  passphrase?: string
): {
  ciphertext: string;
  iv: string;
  authTag: string;
  algorithm: string;
} {
  const key = deriveEncryptionKey(passphrase);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainJson, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    algorithm: ALGORITHM,
  };
}

export function decryptBackupPayload(
  encrypted: {
    ciphertext: string;
    iv: string;
    authTag: string;
  },
  passphrase?: string
): string | null {
  try {
    const key = deriveEncryptionKey(passphrase);
    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(encrypted.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}
