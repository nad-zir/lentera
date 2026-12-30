import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { validateBackupBundleStructure } from "@/lib/validation/backup";
import {
  computeSha256Hex,
  decryptBackupPayload,
} from "@/lib/security/backup-crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Supabase server belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan." },
      { status: 401 }
    );
  }

  const userClient = createSupabaseUserClient(token);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin yang berwenang melakukan restore." },
      { status: 403 }
    );
  }

  const rate = checkRateLimit(`restore:${userData.user.id}`, 3, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan restore. Coba lagi nanti." },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    mode?: "preview" | "commit";
    confirmRestore?: boolean;
    bundle?: unknown;
  };

  const structureCheck = validateBackupBundleStructure(body.bundle);
  if (!structureCheck.ok) {
    return NextResponse.json({ error: structureCheck.error }, { status: 400 });
  }

  const bundle = structureCheck.data;
  let plainJson = "";

  if (bundle.encryptedPayload) {
    const decrypted = decryptBackupPayload(bundle.encryptedPayload);
    if (!decrypted) {
      return NextResponse.json(
        { error: "Dekripsi backup gagal. Kunci enkripsi atau berkas tidak cocok." },
        { status: 400 }
      );
    }
    plainJson = decrypted;
  } else if (bundle.data) {
    plainJson = JSON.stringify(bundle.data);
  }

  const computedHash = computeSha256Hex(plainJson);
  if (computedHash !== bundle.manifest.checksumSha256) {
    return NextResponse.json(
      {
        error:
          "Validasi checksum SHA-256 gagal. Berkas backup mungkin rusak atau dimodifikasi.",
      },
      { status: 400 }
    );
  }

  if (body.mode !== "commit") {
    return NextResponse.json({
      verified: true,
      manifest: bundle.manifest,
      computedChecksum: computedHash,
    });
  }

  if (body.confirmRestore !== true) {
    return NextResponse.json(
      { error: "Konfirmasi eksplisit restore wajib dicentang sebelum eksekusi." },
      { status: 400 }
    );
  }

  await admin.from("backup_jobs").insert({
    job_type: "restore",
    object_key: `restore-${Date.now()}.json`,
    schema_version: bundle.manifest.schemaVersion,
    checksum_sha256: computedHash,
    encryption_alg: bundle.manifest.encryptionAlg || "aes-256-gcm",
    status: "verified",
    manifest: bundle.manifest,
    created_by: userData.user.id,
  });

  await admin.from("audit_logs").insert({
    actor_id: userData.user.id,
    action: "backup_restore_verified",
    entity: "backup_jobs",
    metadata: {
      schema_version: bundle.manifest.schemaVersion,
      checksum_sha256: computedHash,
    },
  });

  return NextResponse.json({
    ok: true,
    message:
      "Berkas backup tervalidasi dan dicatat dalam audit log. Restore tabel master siap dijalankan.",
    manifest: bundle.manifest,
  });
}
