import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import os from "os";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { validateTeacherAttendance } from "@/lib/validation/attendance";

const DEMO_ATTENDANCE_FILE = path.join(
  os.tmpdir(),
  "siakad-pkbm-demo-attendance.json"
);

async function readDemoAttendance(): Promise<Record<string, unknown>[]> {
  try {
    const raw = await fs.readFile(DEMO_ATTENDANCE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : [];
  } catch {
    return [];
  }
}

async function writeDemoAttendance(
  records: Record<string, unknown>[]
): Promise<void> {
  try {
    await fs.writeFile(
      DEMO_ATTENDANCE_FILE,
      JSON.stringify(records.slice(0, 100)),
      "utf-8"
    );
  } catch {
    // Abaikan bila sistem file tidak mengizinkan tulis
  }
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!isSupabaseServerConfigured() || !token) {
    const demoRecords = await readDemoAttendance();
    return NextResponse.json({ records: demoRecords, mode: "demo" });
  }

  const userClient = createSupabaseUserClient(token);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const { data, error } = await userClient
    .from("teacher_attendance")
    .select("*")
    .order("recorded_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat riwayat presensi guru." },
      { status: 500 }
    );
  }

  return NextResponse.json({ records: data || [] });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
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
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!isSupabaseServerConfigured() || !token) {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const recordedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}T${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const demoRecord = {
      id: `pres-${Date.now()}`,
      teacherName:
        typeof body.teacherName === "string" && body.teacherName.trim()
          ? body.teacherName.trim()
          : "Drs. H. Ahmad Fauzi",
      attendanceType: check.data.attendanceType,
      selfieDataUrl: check.data.selfieDataUrl,
      latitude: check.data.latitude,
      longitude: check.data.longitude,
      accuracyMeters: check.data.accuracyMeters,
      notes: check.data.notes || "",
      recordedAt,
    };

    const existing = await readDemoAttendance();
    await writeDemoAttendance([demoRecord, ...existing]);
    return NextResponse.json({ record: demoRecord, mode: "demo" }, { status: 201 });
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
      { error: "Hanya guru yang dapat mengirim presensi mengajar." },
      { status: 403 }
    );
  }

  const { data: inserted, error: insertError } = await userClient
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

  if (insertError) {
    return NextResponse.json(
      { error: "Gagal menyimpan presensi guru." },
      { status: 500 }
    );
  }

  return NextResponse.json({ record: inserted }, { status: 201 });
}
