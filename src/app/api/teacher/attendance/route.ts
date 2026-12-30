import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { validateTeacherAttendance } from "@/lib/validation/attendance";

function toLocalMinuteIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export async function GET(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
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
    .select("full_name, role, is_active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return NextResponse.json({ error: "Profil tidak aktif." }, { status: 403 });
  }

  let query = admin
    .from("teacher_attendance")
    .select(
      "id, teacher_id, attendance_type, selfie_data_url, latitude, longitude, accuracy_meters, notes, recorded_at, profiles(full_name)"
    )
    .order("recorded_at", { ascending: false })
    .limit(500);

  if (profile.role === "teacher") {
    query = query.eq("teacher_id", userData.user.id);
  } else if (profile.role !== "admin" && profile.role !== "principal") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat riwayat presensi guru." },
      { status: 500 }
    );
  }

  const records = (data ?? []).map((row) => {
    const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      teacherName: prof?.full_name || profile.full_name || "Guru",
      attendanceType: row.attendance_type,
      selfieDataUrl: row.selfie_data_url,
      latitude: row.latitude,
      longitude: row.longitude,
      accuracyMeters: row.accuracy_meters ?? undefined,
      notes: row.notes || "",
      recordedAt: toLocalMinuteIso(row.recorded_at),
    };
  });

  return NextResponse.json({ records });
}

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const check = validateTeacherAttendance({
    attendanceType: body.attendanceType as "check_in" | "check_out",
    selfieDataUrl: typeof body.selfieDataUrl === "string" ? body.selfieDataUrl : "",
    latitude: Number(body.latitude),
    longitude: Number(body.longitude),
    accuracyMeters:
      body.accuracyMeters !== undefined ? Number(body.accuracyMeters) : undefined,
    notes: typeof body.notes === "string" ? body.notes : "",
  });

  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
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
    .select("full_name, role, is_active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (
    !profile ||
    !profile.is_active ||
    (profile.role !== "teacher" && profile.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Hanya guru yang dapat mengirim presensi mengajar." },
      { status: 403 }
    );
  }

  const { data: inserted, error: insertError } = await admin
    .from("teacher_attendance")
    .insert({
      teacher_id: userData.user.id,
      attendance_type: check.data.attendanceType,
      selfie_data_url: check.data.selfieDataUrl,
      latitude: check.data.latitude,
      longitude: check.data.longitude,
      accuracy_meters: check.data.accuracyMeters ?? null,
      notes: check.data.notes || "",
    })
    .select()
    .single();

  if (insertError || !inserted) {
    return NextResponse.json(
      { error: "Gagal menyimpan presensi guru." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      record: {
        id: inserted.id,
        teacherName: profile.full_name || "Guru",
        attendanceType: inserted.attendance_type,
        selfieDataUrl: inserted.selfie_data_url,
        latitude: inserted.latitude,
        longitude: inserted.longitude,
        accuracyMeters: inserted.accuracy_meters ?? undefined,
        notes: inserted.notes || "",
        recordedAt: toLocalMinuteIso(inserted.recorded_at),
      },
    },
    { status: 201 }
  );
}
