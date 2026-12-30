import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  validateMeetingPayload,
  type MeetingPlatform,
  type MeetingStatus,
  type MeetingTargetType,
} from "@/lib/validation/meetings";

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
    .from("meetings")
    .select("*")
    .order("start_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar pertemuan." },
      { status: 500 }
    );
  }

  return NextResponse.json({ meetings: data || [] });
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
      { error: "Hanya admin atau guru yang dapat membuat pertemuan." },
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

  const platform: MeetingPlatform =
    body.platform === "zoom" ||
    body.platform === "google_meet" ||
    body.platform === "manual_url"
      ? body.platform
      : "offline";

  const targetType: MeetingTargetType =
    body.targetType === "class_group" ||
    body.targetType === "specific_teacher" ||
    body.targetType === "specific_student"
      ? body.targetType
      : "all_users";

  const status: MeetingStatus =
    body.status === "live" ||
    body.status === "completed" ||
    body.status === "cancelled"
      ? body.status
      : "scheduled";

  const validation = validateMeetingPayload({
    title: typeof body.title === "string" ? body.title : "",
    description: typeof body.description === "string" ? body.description : "",
    platform,
    meetingUrl: typeof body.meetingUrl === "string" ? body.meetingUrl : "",
    location: typeof body.location === "string" ? body.location : "",
    startAt: typeof body.startAt === "string" ? body.startAt : "",
    endAt: typeof body.endAt === "string" ? body.endAt : "",
    timezone: "Asia/Jakarta",
    targetType,
    targetValue: typeof body.targetValue === "string" ? body.targetValue : "",
    status,
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { data: meeting, error: insertError } = await admin
    .from("meetings")
    .insert({
      creator_id: userData.user.id,
      title: validation.data.title,
      description: validation.data.description,
      platform: validation.data.platform,
      meeting_url: validation.data.meetingUrl || null,
      location: validation.data.location || null,
      start_at: validation.data.startAt,
      end_at: validation.data.endAt,
      timezone: "Asia/Jakarta",
      target_type: validation.data.targetType,
      target_value: validation.data.targetValue || null,
      status: validation.data.status,
    })
    .select()
    .single();

  if (insertError || !meeting) {
    return NextResponse.json(
      { error: "Gagal menyimpan jadwal pertemuan." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { message: "Jadwal pertemuan berhasil disimpan.", meeting },
    { status: 201 }
  );
}
