import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { previewStudentCsvImport } from "@/lib/validation/master-data";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "Supabase server belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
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
      { error: "Hanya admin berwenang yang dapat melakukan impor data." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const csvText = typeof body.csvText === "string" ? body.csvText : "";
  const action = body.action === "commit" ? "commit" : "preview";

  const { data: existingProfiles } = await admin
    .from("profiles")
    .select("email");
  const { data: existingStudents } = await admin
    .from("student_profiles")
    .select("student_number");

  const existingEmails = (existingProfiles || [])
    .map((p) => (typeof p.email === "string" ? p.email : ""))
    .filter(Boolean);
  const existingNumbers = (existingStudents || [])
    .map((s) => (typeof s.student_number === "string" ? s.student_number : ""))
    .filter(Boolean);

  const summary = previewStudentCsvImport(csvText, existingEmails, existingNumbers);

  if (action === "preview") {
    return NextResponse.json({ summary });
  }

  const validRows = summary.rows.filter((r) => r.isValid);
  if (validRows.length === 0) {
    return NextResponse.json(
      { error: "Tidak ada baris valid untuk disimpan.", summary },
      { status: 400 }
    );
  }

  let committedCount = 0;
  const commitErrors: { rowNumber: number; error: string }[] = [];

  for (const row of validRows) {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: row.data.email,
      email_confirm: false,
      user_metadata: { full_name: row.data.fullName },
    });

    if (createErr || !created.user) {
      commitErrors.push({
        rowNumber: row.rowNumber,
        error: createErr?.message || "Gagal membuat akun auth",
      });
      continue;
    }

    await admin.from("profiles").upsert(
      {
        id: created.user.id,
        full_name: row.data.fullName,
        email: row.data.email,
        role: "student",
        is_active: true,
      },
      { onConflict: "id" }
    );

    await admin.from("student_profiles").upsert(
      {
        profile_id: created.user.id,
        student_number: row.data.studentNumber,
        gender: row.data.gender,
        birth_date: row.data.birthDate,
      },
      { onConflict: "profile_id" }
    );

    committedCount += 1;
  }

  await admin.from("import_jobs").insert({
    target_type: "students",
    status: commitErrors.length > 0 && committedCount === 0 ? "failed" : "committed",
    summary: {
      totalRows: summary.totalRows,
      validCount: summary.validCount,
      errorCount: summary.errorCount,
      duplicateCount: summary.duplicateCount,
      committedCount,
    },
    errors: commitErrors,
    created_by: userData.user.id,
  });

  await admin.from("audit_logs").insert({
    actor_id: userData.user.id,
    action: "bulk_import_students",
    entity: "import_jobs",
    metadata: {
      committedCount,
      errorCount: summary.errorCount + commitErrors.length,
    },
  });

  return NextResponse.json({
    message: `${committedCount} data murid berhasil diimpor.`,
    committedCount,
    commitErrors,
    summary,
  });
}
