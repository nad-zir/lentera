import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  BACKUP_SCHEMA_VERSION,
  type BackupBundle,
} from "@/lib/validation/backup";
import {
  computeSha256Hex,
  encryptBackupPayload,
} from "@/lib/security/backup-crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";

async function requireAdmin(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return {
      error: NextResponse.json(
        { error: "Supabase server belum dikonfigurasi." },
        { status: 503 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) {
    return {
      error: NextResponse.json(
        { error: "Autentikasi diperlukan." },
        { status: 401 }
      ),
    };
  }

  const userClient = createSupabaseUserClient(token);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return {
      error: NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 }),
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role, is_active, full_name")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || profile.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Hanya admin yang berwenang melakukan backup database." },
        { status: 403 }
      ),
    };
  }

  return {
    admin,
    userId: userData.user.id,
    actorName: profile.full_name || "Admin",
  };
}

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { data: jobs, error } = await auth.admin
    .from("backup_jobs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat riwayat backup." },
      { status: 500 }
    );
  }

  const { data: logs } = await auth.admin
    .from("audit_logs")
    .select("id, action, entity, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  return NextResponse.json({ jobs: jobs || [], auditLogs: logs || [] });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const rate = checkRateLimit(`backup:${auth.userId}`, 5, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan backup. Coba lagi dalam 1 menit." },
      { status: 429 }
    );
  }

  const tableNames = [
    "school_settings",
    "academic_years",
    "semesters",
    "grade_levels",
    "class_groups",
    "subjects",
    "chapters",
    "learning_objectives",
  ] as const;

  const dataSnapshot: Record<string, unknown[]> = {};
  const recordCounts: Record<string, number> = {};

  for (const tbl of tableNames) {
    const { data } = await auth.admin.from(tbl).select("*");
    const rows = data || [];
    dataSnapshot[tbl] = rows;
    recordCounts[tbl] = rows.length;
  }

  const plainJson = JSON.stringify(dataSnapshot);
  const checksumSha256 = computeSha256Hex(plainJson);
  const encrypted = encryptBackupPayload(plainJson);
  const objectKey = `backups/siakad-pkbm-${Date.now()}.enc.json`;

  const bundle: BackupBundle = {
    manifest: {
      appName: "SIAKAD-PKBM",
      schemaVersion: BACKUP_SCHEMA_VERSION,
      createdAt: new Date().toISOString(),
      createdBy: auth.actorName,
      encrypted: true,
      encryptionAlg: encrypted.algorithm,
      checksumSha256,
      recordCounts,
    },
    encryptedPayload: {
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
    },
  };

  const { data: job } = await auth.admin
    .from("backup_jobs")
    .insert({
      job_type: "backup",
      object_key: objectKey,
      schema_version: BACKUP_SCHEMA_VERSION,
      checksum_sha256: checksumSha256,
      encryption_alg: encrypted.algorithm,
      status: "completed",
      manifest: bundle.manifest,
      created_by: auth.userId,
    })
    .select()
    .single();

  await auth.admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "backup_export_encrypted",
    entity: "backup_jobs",
    entity_id: job?.id || null,
    metadata: {
      object_key: objectKey,
      checksum_sha256: checksumSha256,
      record_counts: recordCounts,
    },
  });

  return NextResponse.json({ bundle, job }, { status: 201 });
}
