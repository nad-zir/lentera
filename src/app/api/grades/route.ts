import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { validateGradePayload } from "@/lib/validation/grades";

export async function GET(request: Request) {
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

  const { data, error } = await userClient
    .from("grades")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar nilai." },
      { status: 500 }
    );
  }

  return NextResponse.json({ grades: data || [] });
}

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

  if (
    !profile ||
    !profile.is_active ||
    (profile.role !== "admin" && profile.role !== "teacher")
  ) {
    return NextResponse.json(
      { error: "Akses ditolak. Hanya guru atau admin yang dapat mengelola nilai." },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const check = validateGradePayload({
    studentId: typeof body.studentId === "string" ? body.studentId : "",
    subjectId: typeof body.subjectId === "string" ? body.subjectId : "",
    classGroupId: typeof body.classGroupId === "string" ? body.classGroupId : "",
    taskScore: Number(body.taskScore ?? 0),
    midtermScore: Number(body.midtermScore ?? 0),
    finalExamScore: Number(body.finalExamScore ?? 0),
    notes: typeof body.notes === "string" ? body.notes : "",
  });

  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  if (profile.role === "teacher") {
    const { data: assignment } = await admin
      .from("teaching_assignments")
      .select("id")
      .eq("teacher_id", userData.user.id)
      .eq("subject_id", check.data.subjectId)
      .eq("class_group_id", check.data.classGroupId)
      .maybeSingle();

    if (!assignment) {
      return NextResponse.json(
        { error: "Anda tidak ditugaskan pada kelas dan mata pelajaran tersebut." },
        { status: 403 }
      );
    }
  }

  const { data: inserted, error: insertError } = await userClient
    .from("grades")
    .upsert(
      {
        student_id: check.data.studentId,
        subject_id: check.data.subjectId,
        class_group_id: check.data.classGroupId,
        task_score: check.data.taskScore,
        midterm_score: check.data.midtermScore,
        final_exam_score: check.data.finalExamScore,
        final_score: check.data.finalScore,
        predicate: check.data.predicate,
        notes: check.data.notes,
        finalized_by: userData.user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id,subject_id,class_group_id,semester_id" }
    )
    .select()
    .single();

  if (insertError) {
    return NextResponse.json(
      { error: "Gagal menyimpan nilai siswa." },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: userData.user.id,
    action: "grade_upsert",
    entity: "grades",
    entity_id: inserted.id,
    metadata: {
      subject_id: check.data.subjectId,
      class_group_id: check.data.classGroupId,
      final_score: check.data.finalScore,
    },
  });

  return NextResponse.json({ grade: inserted }, { status: 201 });
}
