import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { validateSchoolSettings } from "@/lib/validation/master-data";

async function requireAdmin(request: Request): Promise<
  | { ok: true; userId: string }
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

  if (!profile || !profile.is_active || profile.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Hanya admin berwenang yang dapat mengakses pengaturan sekolah." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, userId: userData.user.id };
}

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("school_settings")
    .select("id, school_name, npsn, address, email, phone, principal_name, tagline, updated_at")
    .limit(1)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Gagal memuat identitas sekolah." }, { status: 500 });
  }

  return NextResponse.json({ settings: data });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const validation = validateSchoolSettings({
    schoolName: typeof body.schoolName === "string" ? body.schoolName : "",
    npsn: typeof body.npsn === "string" ? body.npsn : "",
    address: typeof body.address === "string" ? body.address : "",
    email: typeof body.email === "string" ? body.email : "",
    phone: typeof body.phone === "string" ? body.phone : "",
    principalName: typeof body.principalName === "string" ? body.principalName : "",
    tagline: typeof body.tagline === "string" ? body.tagline : "",
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("school_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  const payload = {
    school_name: validation.data.schoolName,
    npsn: validation.data.npsn || null,
    address: validation.data.address || null,
    email: validation.data.email || null,
    phone: validation.data.phone || null,
    principal_name: validation.data.principalName || null,
    tagline: validation.data.tagline || null,
    updated_by: auth.userId,
  };

  const result = existing
    ? await admin.from("school_settings").update(payload).eq("id", existing.id).select().single()
    : await admin.from("school_settings").insert(payload).select().single();

  if (result.error) {
    return NextResponse.json({ error: "Gagal menyimpan identitas sekolah." }, { status: 500 });
  }

  await admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "update_school_settings",
    entity: "school_settings",
    entity_id: String(result.data.id),
    metadata: { school_name: validation.data.schoolName },
  });

  return NextResponse.json({
    message: "Identitas sekolah berhasil disimpan.",
    settings: result.data,
  });
}
