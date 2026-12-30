import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";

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
    .from("report_cards")
    .select("*, report_card_items(*)")
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat data rapor." },
      { status: 500 }
    );
  }

  return NextResponse.json({ reportCards: data || [] });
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

  if (!profile || !profile.is_active || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin yang dapat mempublikasikan rapor." },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
  const classGroupId =
    typeof body.classGroupId === "string" ? body.classGroupId.trim() : "";
  const status = body.status === "published" ? "published" : "draft";
  const homeroomNote =
    typeof body.homeroomNote === "string" ? body.homeroomNote.trim().slice(0, 500) : "";

  if (!studentId || !classGroupId) {
    return NextResponse.json(
      { error: "Identitas siswa dan rombel wajib diisi." },
      { status: 400 }
    );
  }

  const { data: saved, error: saveError } = await admin
    .from("report_cards")
    .upsert(
      {
        student_id: studentId,
        class_group_id: classGroupId,
        status,
        homeroom_note: homeroomNote,
        published_at: status === "published" ? new Date().toISOString() : null,
        published_by: status === "published" ? userData.user.id : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id,class_group_id,semester_id" }
    )
    .select()
    .single();

  if (saveError) {
    return NextResponse.json(
      { error: "Gagal memperbarui status rapor." },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: userData.user.id,
    action: status === "published" ? "report_card_publish" : "report_card_draft",
    entity: "report_cards",
    entity_id: saved.id,
    metadata: { student_id: studentId, class_group_id: classGroupId, status },
  });

  return NextResponse.json({ reportCard: saved }, { status: 201 });
}
