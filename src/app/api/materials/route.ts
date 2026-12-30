import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  validateMaterialPayload,
  type MaterialAttachmentInput,
} from "@/lib/validation/materials";

export async function GET(request: Request) {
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

  // Query via user-scoped client so RLS enforces student enrollment & release_at
  const { data, error } = await userClient
    .from("learning_materials")
    .select(
      "id, chapter_id, teacher_id, title, content, release_at, status, created_at, material_objectives (objective_id, learning_objectives (id, description, sequence)), material_attachments (id, attachment_type, title, object_key, external_url, mime_type, file_size_bytes), lesson_schedules (id, class_group_id, meeting_no, start_at, end_at)"
    )
    .order("release_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Gagal memuat materi pembelajaran." }, { status: 500 });
  }

  return NextResponse.json({ materials: data || [] });
}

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

  if (
    !profile ||
    !profile.is_active ||
    (profile.role !== "teacher" && profile.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Hanya guru atau admin yang dapat membuat materi pembelajaran." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const attachments = Array.isArray(body.attachments)
    ? (body.attachments as MaterialAttachmentInput[])
    : [];

  const validation = validateMaterialPayload({
    chapterId: typeof body.chapterId === "string" ? body.chapterId : "",
    classGroupId: typeof body.classGroupId === "string" ? body.classGroupId : "",
    title: typeof body.title === "string" ? body.title : "",
    content: typeof body.content === "string" ? body.content : "",
    meetingNo: typeof body.meetingNo === "number" ? body.meetingNo : Number(body.meetingNo || 1),
    startAt: typeof body.startAt === "string" ? body.startAt : "",
    endAt: typeof body.endAt === "string" ? body.endAt : "",
    releaseAt: typeof body.releaseAt === "string" ? body.releaseAt : "",
    status:
      body.status === "published" || body.status === "scheduled"
        ? body.status
        : "draft",
    attachments,
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { data: material, error: insertError } = await admin
    .from("learning_materials")
    .insert({
      chapter_id: validation.data.chapterId,
      teacher_id: userData.user.id,
      title: validation.data.title,
      content: validation.data.content,
      release_at: validation.data.releaseAt,
      status: validation.data.status,
    })
    .select()
    .single();

  if (insertError || !material) {
    return NextResponse.json({ error: "Gagal menyimpan materi." }, { status: 500 });
  }

  await admin.from("lesson_schedules").insert({
    material_id: material.id,
    class_group_id: validation.data.classGroupId,
    meeting_no: validation.data.meetingNo,
    start_at: validation.data.startAt,
    end_at: validation.data.endAt,
  });

  if (validation.data.attachments.length > 0) {
    const attachmentRows = validation.data.attachments.map((att) => ({
      material_id: material.id,
      attachment_type: att.type,
      title: att.title,
      object_key: att.type === "youtube" ? null : att.urlOrName,
      external_url: att.type === "youtube" ? att.urlOrName : null,
      mime_type: att.mimeType || null,
      file_size_bytes: att.fileSizeBytes || null,
    }));

    await admin.from("material_attachments").insert(attachmentRows);
  }

  return NextResponse.json(
    { message: "Materi, lampiran, dan jadwal berhasil disimpan.", material },
    { status: 201 }
  );
}
