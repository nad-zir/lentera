import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { getVerifiedApiAuth } from "@/lib/supabase/api-auth-cache";
import {
  validateMaterialPayload,
  type MaterialAttachmentInput,
} from "@/lib/validation/materials";

export const dynamic = "force-dynamic";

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

  let studentClassId: string | null = null;
  if (role === "student") {
    const { data: sp } = await admin
      .from("student_profiles")
      .select("class_group_id")
      .eq("profile_id", userId)
      .maybeSingle();
    studentClassId = sp?.class_group_id ?? null;
  }

  let query = admin
    .from("learning_materials")
    .select(
      "id, chapter_id, teacher_id, title, content, release_at, status, created_at, chapters(title, subjects(name)), material_objectives(objective_id, learning_objectives(id, description, sequence)), material_attachments(id, attachment_type, title, object_key, external_url, mime_type, file_size_bytes), lesson_schedules(id, class_group_id, meeting_no, start_at, end_at, class_groups(name))"
    )
    .order("release_at", { ascending: false });

  if (role === "teacher") {
    query = query.eq("teacher_id", userId);
  } else if (role === "student") {
    query = query.in("status", ["published", "scheduled"]);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat materi pembelajaran." },
      { status: 500 }
    );
  }

  const nowMs = Date.now();
  const materials = (data ?? [])
    .filter((row) => {
      if (role !== "student") return true;
      if (!studentClassId) return false;
      const releaseMs = row.release_at ? new Date(row.release_at).getTime() : 0;
      if (row.status === "scheduled" && releaseMs > nowMs) return false;
      const scheds = Array.isArray(row.lesson_schedules) ? row.lesson_schedules : [];
      return scheds.some((s) => s.class_group_id === studentClassId);
    })
    .map((row) => {
      const ch = Array.isArray(row.chapters) ? row.chapters[0] : row.chapters;
      const rawSubj = ch?.subjects as
        | { name?: string }
        | { name?: string }[]
        | null
        | undefined;
      const subj = Array.isArray(rawSubj) ? rawSubj[0] : rawSubj;
      const scheds = Array.isArray(row.lesson_schedules)
        ? row.lesson_schedules
        : [];
      const firstSched = scheds[0];
      const rawCg = firstSched?.class_groups as
        | { name?: string }
        | { name?: string }[]
        | null
        | undefined;
      const cg = Array.isArray(rawCg) ? rawCg[0] : rawCg;

      const rawObjs = Array.isArray(row.material_objectives)
        ? row.material_objectives
        : [];
      const objectives = rawObjs
        .map((mo) => {
          const lo = Array.isArray(mo.learning_objectives)
            ? mo.learning_objectives[0]
            : mo.learning_objectives;
          return lo
            ? {
                id: lo.id,
                sequence: lo.sequence,
                description: lo.description,
              }
            : null;
        })
        .filter((x): x is { id: string; sequence: number; description: string } =>
          Boolean(x)
        )
        .sort((a, b) => a.sequence - b.sequence);

      const rawAtts = Array.isArray(row.material_attachments)
        ? row.material_attachments
        : [];
      const attachments = rawAtts.map((att) => ({
        id: att.id,
        type: att.attachment_type,
        title: att.title,
        urlOrName: att.external_url || att.object_key || att.title,
        mimeType: att.mime_type || undefined,
        fileSizeBytes: att.file_size_bytes ? Number(att.file_size_bytes) : undefined,
      }));

      return {
        id: row.id,
        chapterId: row.chapter_id,
        chapterTitle: ch?.title || "BAB Pembelajaran",
        subject: subj?.name || "-",
        classGroup: cg?.name || "-",
        title: row.title,
        content: row.content || "",
        meetingNo: firstSched?.meeting_no ?? 1,
        startAt: firstSched?.start_at
          ? String(firstSched.start_at).slice(0, 16)
          : "",
        endAt: firstSched?.end_at ? String(firstSched.end_at).slice(0, 16) : "",
        releaseAt: row.release_at ? String(row.release_at).slice(0, 16) : "",
        status: row.status,
        objectives,
        attachments,
      };
    });

  return NextResponse.json(
    { materials },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const ctx = await getAuthContext(request);
  if ("error" in ctx) return ctx.error;
  const { admin, userId, role } = ctx;

  if (role !== "teacher" && role !== "admin") {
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

  if (body.action === "copy") {
    const sourceId = typeof body.sourceMaterialId === "string" ? body.sourceMaterialId : "";
    const targetClassNames = Array.isArray(body.classGroups)
      ? body.classGroups.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      : [];

    if (!sourceId || targetClassNames.length === 0) {
      return NextResponse.json(
        { error: "Materi sumber dan minimal 1 kelas tujuan wajib dipilih." },
        { status: 400 }
      );
    }

    const { data: sourceMat, error: srcErr } = await admin
      .from("learning_materials")
      .select(
        "id, chapter_id, teacher_id, title, content, release_at, status, material_attachments(attachment_type, title, object_key, external_url, mime_type, file_size_bytes), lesson_schedules(meeting_no, start_at, end_at)"
      )
      .eq("id", sourceId)
      .maybeSingle();

    if (srcErr || !sourceMat) {
      return NextResponse.json({ error: "Materi sumber tidak ditemukan." }, { status: 404 });
    }
    if (role === "teacher" && sourceMat.teacher_id !== userId) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const { data: targetClasses } = await admin
      .from("class_groups")
      .select("id, name")
      .in("name", targetClassNames);

    if (!targetClasses || targetClasses.length === 0) {
      return NextResponse.json({ error: "Kelas tujuan tidak ditemukan." }, { status: 404 });
    }

    const scheds = Array.isArray(sourceMat.lesson_schedules) ? sourceMat.lesson_schedules : [];
    const baseSched = scheds[0];
    const atts = Array.isArray(sourceMat.material_attachments)
      ? sourceMat.material_attachments
      : [];

    let copiedCount = 0;
    for (const cg of targetClasses) {
      const { data: cloned, error: cloneErr } = await admin
        .from("learning_materials")
        .insert({
          chapter_id: sourceMat.chapter_id,
          teacher_id: userId,
          title: sourceMat.title,
          content: sourceMat.content,
          release_at: sourceMat.release_at,
          status: sourceMat.status,
        })
        .select("id")
        .single();

      if (cloneErr || !cloned) continue;

      await admin.from("lesson_schedules").insert({
        material_id: cloned.id,
        class_group_id: cg.id,
        meeting_no: baseSched?.meeting_no ?? 1,
        start_at: baseSched?.start_at ?? new Date().toISOString(),
        end_at: baseSched?.end_at ?? new Date(Date.now() + 90 * 60_000).toISOString(),
      });

      if (atts.length > 0) {
        await admin.from("material_attachments").insert(
          atts.map((att) => ({
            material_id: cloned.id,
            attachment_type: att.attachment_type,
            title: att.title,
            object_key: att.object_key,
            external_url: att.external_url,
            mime_type: att.mime_type,
            file_size_bytes: att.file_size_bytes,
          }))
        );
      }
      copiedCount++;
    }

    return NextResponse.json({ copiedCount }, { status: 201 });
  }

  const attachments = Array.isArray(body.attachments)
    ? (body.attachments as MaterialAttachmentInput[])
    : [];

  let classGroupId =
    typeof body.classGroupId === "string" ? body.classGroupId : "";
  if (!classGroupId && typeof body.classGroup === "string" && body.classGroup.trim()) {
    const { data: cg } = await admin
      .from("class_groups")
      .select("id")
      .eq("name", body.classGroup.trim())
      .limit(1)
      .maybeSingle();
    classGroupId = cg?.id || "";
  }

  const validation = validateMaterialPayload({
    chapterId: typeof body.chapterId === "string" ? body.chapterId : "",
    classGroupId,
    title: typeof body.title === "string" ? body.title : "",
    content: typeof body.content === "string" ? body.content : "",
    meetingNo:
      typeof body.meetingNo === "number"
        ? body.meetingNo
        : Number(body.meetingNo || 1),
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
      teacher_id: userId,
      title: validation.data.title,
      content: validation.data.content,
      release_at: new Date(validation.data.releaseAt).toISOString(),
      status: validation.data.status,
    })
    .select("id")
    .single();

  if (insertError || !material) {
    return NextResponse.json({ error: "Gagal menyimpan materi." }, { status: 500 });
  }

  await admin.from("lesson_schedules").insert({
    material_id: material.id,
    class_group_id: validation.data.classGroupId,
    meeting_no: validation.data.meetingNo,
    start_at: new Date(validation.data.startAt).toISOString(),
    end_at: new Date(validation.data.endAt).toISOString(),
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
    { message: "Materi, lampiran, dan jadwal berhasil disimpan.", id: material.id },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const ctx = await getAuthContext(request);
  if ("error" in ctx) return ctx.error;
  const { admin, userId, role } = ctx;

  if (role !== "teacher" && role !== "admin") {
    return NextResponse.json(
      { error: "Hanya guru atau admin yang dapat menghapus materi." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json(
      { error: "ID materi wajib diisi." },
      { status: 400 }
    );
  }

  const { data: existing } = await admin
    .from("learning_materials")
    .select("id, teacher_id")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json(
      { error: "Materi tidak ditemukan." },
      { status: 404 }
    );
  }

  if (role === "teacher" && existing.teacher_id !== userId) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin menghapus materi ini." },
      { status: 403 }
    );
  }

  const { error } = await admin.from("learning_materials").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ deleted: 1 });
}
