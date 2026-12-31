import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { validateChapterPayload } from "@/lib/validation/chapters";

export const dynamic = "force-dynamic";

async function requireTeacherOrAdmin(request: Request): Promise<
  | { ok: true; userId: string; role: "admin" | "teacher" }
  | { ok: false; response: NextResponse }
> {
  if (!isSupabaseServerConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase server belum dikonfigurasi." },
        { status: 503 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 }),
    };
  }

  const userClient = createSupabaseUserClient(token);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 }),
    };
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
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Hanya guru atau admin berwenang yang dapat mengelola BAB & TP." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, userId: userData.user.id, role: profile.role };
}

export async function GET(request: Request) {
  const auth = await requireTeacherOrAdmin(request);
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("chapters")
    .select(
      "id, subject_id, teacher_id, title, description, sequence, status, created_at, updated_at, learning_objectives (id, description, sequence)"
    )
    .order("sequence", { ascending: true });

  if (auth.role === "teacher") {
    query = query.eq("teacher_id", auth.userId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Gagal memuat daftar BAB." }, { status: 500 });
  }

  return NextResponse.json(
    { chapters: data || [] },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const auth = await requireTeacherOrAdmin(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const validation = validateChapterPayload({
    subjectId: typeof body.subjectId === "string" ? body.subjectId : "",
    title: typeof body.title === "string" ? body.title : "",
    description: typeof body.description === "string" ? body.description : "",
    status: typeof body.status === "string" ? (body.status as "draft" | "published" | "archived") : "draft",
    objectives: Array.isArray(body.objectives) ? body.objectives : [],
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  // Verifikasi guru ditugaskan pada mapel ini (kecuali admin)
  if (auth.role === "teacher") {
    const { data: assigned } = await admin
      .from("teaching_assignments")
      .select("id")
      .eq("teacher_id", auth.userId)
      .eq("subject_id", validation.data.subjectId)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (!assigned) {
      return NextResponse.json(
        { error: "Anda tidak memiliki penugasan mengajar pada mata pelajaran ini." },
        { status: 403 }
      );
    }
  }

  const { data: lastChapter } = await admin
    .from("chapters")
    .select("sequence")
    .eq("subject_id", validation.data.subjectId)
    .eq("teacher_id", auth.userId)
    .order("sequence", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSequence = (lastChapter?.sequence || 0) + 1;

  const { data: createdChapter, error: insertError } = await admin
    .from("chapters")
    .insert({
      subject_id: validation.data.subjectId,
      teacher_id: auth.userId,
      title: validation.data.title,
      description: validation.data.description || null,
      sequence: nextSequence,
      status: validation.data.status,
    })
    .select()
    .single();

  if (insertError || !createdChapter) {
    return NextResponse.json({ error: "Gagal membuat BAB baru." }, { status: 500 });
  }

  const objectiveRows = validation.data.objectives.map((obj) => ({
    chapter_id: createdChapter.id,
    description: obj.description,
    sequence: obj.sequence,
  }));

  const { data: createdObjectives, error: objError } = await admin
    .from("learning_objectives")
    .insert(objectiveRows)
    .select();

  if (objError) {
    return NextResponse.json(
      { error: "BAB dibuat tetapi gagal menyimpan Tujuan Pembelajaran." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      message: "BAB dan Tujuan Pembelajaran berhasil dibuat.",
      chapter: {
        ...createdChapter,
        learning_objectives: createdObjectives || [],
      },
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const auth = await requireTeacherOrAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) {
    return NextResponse.json({ error: "ID BAB wajib diisi." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("chapters")
    .select("id, teacher_id, subject_id")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "BAB tidak ditemukan." }, { status: 404 });
  }
  if (auth.role === "teacher" && existing.teacher_id !== auth.userId) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  if (
    typeof body.status === "string" &&
    !body.title &&
    !Array.isArray(body.objectives)
  ) {
    const { error } = await admin
      .from("chapters")
      .update({ status: body.status })
      .eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ updated: true });
  }

  const validation = validateChapterPayload({
    subjectId: existing.subject_id,
    title: typeof body.title === "string" ? body.title : "",
    description: typeof body.description === "string" ? body.description : "",
    status:
      typeof body.status === "string"
        ? (body.status as "draft" | "published" | "archived")
        : "draft",
    objectives: Array.isArray(body.objectives) ? body.objectives : [],
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { error: updErr } = await admin
    .from("chapters")
    .update({
      title: validation.data.title,
      description: validation.data.description || null,
      status: validation.data.status,
    })
    .eq("id", id);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  await admin.from("learning_objectives").delete().eq("chapter_id", id);
  const { error: objErr } = await admin.from("learning_objectives").insert(
    validation.data.objectives.map((o) => ({
      chapter_id: id,
      description: o.description,
      sequence: o.sequence,
    }))
  );

  if (objErr) {
    return NextResponse.json({ error: objErr.message }, { status: 400 });
  }

  return NextResponse.json({ updated: true });
}

export async function DELETE(request: Request) {
  const auth = await requireTeacherOrAdmin(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID BAB wajib diisi." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  let query = admin.from("chapters").delete().eq("id", id);
  if (auth.role === "teacher") {
    query = query.eq("teacher_id", auth.userId);
  }
  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: 1 });
}
