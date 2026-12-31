import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { getVerifiedApiAuth } from "@/lib/supabase/api-auth-cache";

export const dynamic = "force-dynamic";
import {
  validateAssessmentPayload,
  type AssessmentQuestionInput,
  type AssessmentStatus,
  type AssessmentType,
  type QuestionType,
} from "@/lib/validation/assessments";

async function getAuthContext(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return {
      error: NextResponse.json(
        { error: "Supabase server belum dikonfigurasi." },
        { status: 503 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return {
      error: NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 }),
    };
  }

  const verified = await getVerifiedApiAuth(token);
  if (!verified) {
    return {
      error: NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 }),
    };
  }

  if (!verified.isActive) {
    return {
      error: NextResponse.json({ error: "Akun tidak aktif." }, { status: 403 }),
    };
  }

  const admin = createSupabaseAdminClient();
  return { admin, userId: verified.userId, role: verified.role };
}

export async function GET(request: Request) {
  const ctx = await getAuthContext(request);
  if ("error" in ctx) return ctx.error;

  const { admin, userId, role } = ctx;
  const isStudent = role === "student";

  let studentClassId: string | null = null;
  if (isStudent) {
    const { data: sp } = await admin
      .from("student_profiles")
      .select("class_group_id")
      .eq("profile_id", userId)
      .maybeSingle();
    studentClassId = sp?.class_group_id ?? null;
  }

  let query = admin
    .from("assessments")
    .select(
      "id, teacher_id, chapter_id, title, description, assessment_type, shuffle_questions, due_at, status, created_at, chapters(title), assessment_targets(class_group_id, subject_id, class_groups(name), subjects(name)), assessment_questions(id, sequence, question_type, prompt, options, answer_key, rubric, max_score)"
    )
    .order("created_at", { ascending: false });

  if (role === "teacher") {
    query = query.eq("teacher_id", userId);
  } else if (isStudent) {
    query = query.in("status", ["published", "closed"]);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar asesmen." },
      { status: 500 }
    );
  }

  const filtered = (data || []).filter((item) => {
    if (!isStudent) return true;
    if (!studentClassId) return false;
    const targets = Array.isArray(item.assessment_targets)
      ? item.assessment_targets
      : [];
    return targets.some((t) => t.class_group_id === studentClassId);
  });

  const assessments = filtered.map((item) => {
    const targets = Array.isArray(item.assessment_targets)
      ? item.assessment_targets
      : [];
    const firstTarget = targets[0];
    const cg = firstTarget
      ? Array.isArray(firstTarget.class_groups)
        ? firstTarget.class_groups[0]
        : firstTarget.class_groups
      : null;
    const subj = firstTarget
      ? Array.isArray(firstTarget.subjects)
        ? firstTarget.subjects[0]
        : firstTarget.subjects
      : null;
    const ch = Array.isArray(item.chapters) ? item.chapters[0] : item.chapters;

    const rawQuestions = Array.isArray(item.assessment_questions)
      ? [...item.assessment_questions].sort((a, b) => a.sequence - b.sequence)
      : [];

    const questions: AssessmentQuestionInput[] = rawQuestions.map((q) => {
      const optsRaw = q.options as
        | string[]
        | { list?: string[]; imageDataUrl?: string }
        | null;
      const options = Array.isArray(optsRaw)
        ? optsRaw
        : Array.isArray(optsRaw?.list)
        ? optsRaw.list
        : [];
      const imageDataUrl =
        !Array.isArray(optsRaw) && typeof optsRaw?.imageDataUrl === "string"
          ? optsRaw.imageDataUrl
          : undefined;

      return {
        id: q.id,
        sequence: q.sequence,
        questionType: q.question_type as QuestionType,
        prompt: q.prompt,
        imageDataUrl,
        options,
        answerKey: isStudent ? "" : q.answer_key || "",
        rubric: q.rubric || "",
        maxScore: Number(q.max_score),
      };
    });

    return {
      id: item.id,
      title: item.title,
      description: item.description || "",
      assessmentType: item.assessment_type as AssessmentType,
      classGroup: cg?.name || "-",
      subject: subj?.name || "-",
      chapterTitle: ch?.title || "",
      shuffleQuestions: Boolean(item.shuffle_questions),
      dueAt: item.due_at ? String(item.due_at).slice(0, 16) : "",
      status: item.status as AssessmentStatus,
      questions,
    };
  });

  return NextResponse.json({ assessments });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext(request);
  if ("error" in ctx) return ctx.error;
  const { admin, userId, role } = ctx;

  if (role !== "teacher" && role !== "admin") {
    return NextResponse.json(
      { error: "Hanya guru atau admin yang dapat mengelola asesmen." },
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

  const [{ data: cg }, { data: subj }] = await Promise.all([
    admin
      .from("class_groups")
      .select("id")
      .eq("name", validation.data.classGroup)
      .limit(1)
      .maybeSingle(),
    admin
      .from("subjects")
      .select("id")
      .eq("name", validation.data.subject)
      .limit(1)
      .maybeSingle(),
  ]);

  if (!cg || !subj) {
    return NextResponse.json(
      { error: "Kelas atau mata pelajaran tidak ditemukan di database." },
      { status: 400 }
    );
  }

  const existingId = typeof body.id === "string" && body.id.length > 10 ? body.id : null;
  const chapterId =
    typeof body.chapterId === "string" && body.chapterId.length > 10
      ? body.chapterId
      : null;
  let assessmentId = existingId;

  if (existingId) {
    const { data: existingAsm } = await admin
      .from("assessments")
      .select("id, teacher_id")
      .eq("id", existingId)
      .maybeSingle();

    if (existingAsm && (role === "admin" || existingAsm.teacher_id === userId)) {
      const updatePayload: Record<string, unknown> = {
        title: validation.data.title,
        description: validation.data.description,
        assessment_type: validation.data.assessmentType,
        shuffle_questions: validation.data.shuffleQuestions,
        due_at: new Date(validation.data.dueAt).toISOString(),
        status: validation.data.status,
      };
      if (chapterId) updatePayload.chapter_id = chapterId;

      await admin
        .from("assessments")
        .update(updatePayload)
        .eq("id", existingId);

      await admin.from("assessment_targets").delete().eq("assessment_id", existingId);
      await admin.from("assessment_questions").delete().eq("assessment_id", existingId);
    } else {
      assessmentId = null;
    }
  }

  if (!assessmentId) {
    const { data: assessment, error: insertError } = await admin
      .from("assessments")
      .insert({
        teacher_id: userId,
        chapter_id: chapterId,
        title: validation.data.title,
        description: validation.data.description,
        assessment_type: validation.data.assessmentType,
        shuffle_questions: validation.data.shuffleQuestions,
        due_at: new Date(validation.data.dueAt).toISOString(),
        status: validation.data.status,
      })
      .select("id")
      .single();

    if (insertError || !assessment) {
      return NextResponse.json(
        { error: "Gagal menyimpan asesmen." },
        { status: 500 }
      );
    }
    assessmentId = assessment.id;
  }

  await admin.from("assessment_targets").insert({
    assessment_id: assessmentId,
    class_group_id: cg.id,
    subject_id: subj.id,
  });

  const questionRows = validation.data.questions.map((q) => ({
    assessment_id: assessmentId,
    sequence: q.sequence,
    question_type: q.questionType,
    prompt: q.prompt,
    options: q.imageDataUrl
      ? { list: q.options, imageDataUrl: q.imageDataUrl }
      : q.options,
    answer_key: q.answerKey || null,
    rubric: q.rubric || null,
    max_score: q.maxScore,
  }));

  await admin.from("assessment_questions").insert(questionRows);

  return NextResponse.json(
    { message: "Asesmen dan soal berhasil disimpan.", id: assessmentId },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const ctx = await getAuthContext(request);
  if ("error" in ctx) return ctx.error;
  const { admin, userId, role } = ctx;

  if (role !== "teacher" && role !== "admin") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID asesmen wajib diisi." }, { status: 400 });
  }

  let query = admin.from("assessments").delete().eq("id", id);
  if (role === "teacher") {
    query = query.eq("teacher_id", userId);
  }
  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: 1 });
}
