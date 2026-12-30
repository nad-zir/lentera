import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  validateAssessmentPayload,
  type AssessmentQuestionInput,
  type AssessmentStatus,
  type AssessmentType,
} from "@/lib/validation/assessments";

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

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .maybeSingle();

  const isStudent = profile?.role === "student";

  const { data, error } = await userClient
    .from("assessments")
    .select(
      "id, teacher_id, chapter_id, title, description, assessment_type, shuffle_questions, due_at, status, created_at, assessment_targets (id, class_group_id, subject_id), assessment_questions (id, sequence, question_type, prompt, options, answer_key, rubric, max_score)"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar asesmen." },
      { status: 500 }
    );
  }

  // Sembunyikan kunci jawaban dari respons siswa
  const sanitized = (data || []).map((item) => ({
    ...item,
    assessment_questions: Array.isArray(item.assessment_questions)
      ? item.assessment_questions.map((q) =>
          isStudent ? { ...q, answer_key: undefined } : q
        )
      : [],
  }));

  return NextResponse.json({ assessments: sanitized });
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
    (profile.role !== "teacher" && profile.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Hanya guru atau admin yang dapat membuat asesmen." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const questions = Array.isArray(body.questions)
    ? (body.questions as AssessmentQuestionInput[])
    : [];

  const assessmentType: AssessmentType =
    body.assessmentType === "chapter_summative" ||
    body.assessmentType === "midterm" ||
    body.assessmentType === "final"
      ? body.assessmentType
      : "daily";

  const status: AssessmentStatus =
    body.status === "published" || body.status === "closed"
      ? body.status
      : "draft";

  const validation = validateAssessmentPayload({
    title: typeof body.title === "string" ? body.title : "",
    description: typeof body.description === "string" ? body.description : "",
    assessmentType,
    classGroup: typeof body.classGroup === "string" ? body.classGroup : "",
    subject: typeof body.subject === "string" ? body.subject : "",
    chapterTitle:
      typeof body.chapterTitle === "string" ? body.chapterTitle : undefined,
    shuffleQuestions: Boolean(body.shuffleQuestions),
    dueAt: typeof body.dueAt === "string" ? body.dueAt : "",
    status,
    questions,
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { data: assessment, error: insertError } = await admin
    .from("assessments")
    .insert({
      teacher_id: userData.user.id,
      title: validation.data.title,
      description: validation.data.description,
      assessment_type: validation.data.assessmentType,
      shuffle_questions: validation.data.shuffleQuestions,
      due_at: validation.data.dueAt,
      status: validation.data.status,
    })
    .select()
    .single();

  if (insertError || !assessment) {
    return NextResponse.json(
      { error: "Gagal menyimpan asesmen." },
      { status: 500 }
    );
  }

  const questionRows = validation.data.questions.map((q) => ({
    assessment_id: assessment.id,
    sequence: q.sequence,
    question_type: q.questionType,
    prompt: q.prompt,
    options: q.options,
    answer_key: q.answerKey || null,
    rubric: q.rubric || null,
    max_score: q.maxScore,
  }));

  await admin.from("assessment_questions").insert(questionRows);

  return NextResponse.json(
    { message: "Asesmen dan soal berhasil disimpan.", assessment },
    { status: 201 }
  );
}
