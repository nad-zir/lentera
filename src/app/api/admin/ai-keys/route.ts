import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { maskApiKey, validateGeminiKeyInput } from "@/lib/validation/ai";

async function requireAdmin(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return {
      error: NextResponse.json(
        { error: "Supabase server belum dikonfigurasi." },
        { status: 503 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) {
    return {
      error: NextResponse.json(
        { error: "Autentikasi diperlukan." },
        { status: 401 }
      ),
    };
  }

  const userClient = createSupabaseUserClient(token);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return {
      error: NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 }),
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
      error: NextResponse.json(
        { error: "Hanya admin yang dapat mengelola Google AI Studio API Key." },
        { status: 403 }
      ),
    };
  }

  return { admin, userId: userData.user.id };
}

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const [keysRes, logsRes] = await Promise.all([
    auth.admin
      .from("ai_provider_keys")
      .select(
        "id, label, provider, key_preview, base_url, model_name, priority, is_active, last_status, last_used_at, created_at"
      )
      .order("priority", { ascending: true }),
    auth.admin
      .from("ai_generation_logs")
      .select(
        "id, teacher_id, provider, model_name, feature_type, prompt_summary, result_preview, status, key_label, created_at, profiles(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (keysRes.error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar API key Gemini." },
      { status: 500 }
    );
  }

  const logs = (logsRes.data ?? []).map((row) => {
    const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      teacherName: prof?.full_name || "Guru",
      provider: row.provider || "google-gemini",
      modelName: row.model_name || "-",
      featureType: row.feature_type,
      promptSummary: row.prompt_summary,
      resultText: row.result_preview || "",
      status: row.status || "draft",
      keyLabel: row.key_label || "-",
      createdAt: row.created_at,
    };
  });

  return NextResponse.json({ keys: keysRes.data || [], logs });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const check = validateGeminiKeyInput({
    label: typeof body.label === "string" ? body.label : "",
    provider:
      body.provider === "free-ai" || body.provider === "openai-compatible"
        ? body.provider
        : "google-gemini",
    apiKey: typeof body.apiKey === "string" ? body.apiKey : "",
    baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : undefined,
    modelName:
      typeof body.modelName === "string" ? body.modelName : "gemini-2.5-flash",
    priority: Number(body.priority ?? 1),
  });

  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const keyPreview = maskApiKey(check.data.apiKey);
  const { data: inserted, error: insertError } = await auth.admin
    .from("ai_provider_keys")
    .insert({
      label: check.data.label,
      provider: check.data.provider,
      api_key_secret: check.data.apiKey,
      key_preview: keyPreview,
      base_url: check.data.baseUrl,
      model_name: check.data.modelName,
      priority: check.data.priority,
      is_active: true,
      last_status: "ready",
      created_by: auth.userId,
    })
    .select(
      "id, label, provider, key_preview, base_url, model_name, priority, is_active, last_status, created_at"
    )
    .single();

  if (insertError) {
    return NextResponse.json(
      { error: "Gagal menyimpan API key Gemini." },
      { status: 500 }
    );
  }

  await auth.admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "ai_key_add",
    entity: "ai_provider_keys",
    entity_id: inserted.id,
    metadata: {
      label: check.data.label,
      model_name: check.data.modelName,
      key_preview: keyPreview,
    },
  });

  return NextResponse.json({ key: inserted }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "ID key wajib diisi." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (typeof body.isActive === "boolean") updates.is_active = body.isActive;
  if (typeof body.priority === "number" && Number.isInteger(body.priority)) {
    updates.priority = Math.max(1, Math.min(99, body.priority));
  }

  const { data, error } = await auth.admin
    .from("ai_provider_keys")
    .update(updates)
    .eq("id", id)
    .select(
      "id, label, provider, key_preview, model_name, priority, is_active, last_status, created_at"
    )
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Gagal memperbarui status API key." },
      { status: 500 }
    );
  }

  return NextResponse.json({ key: data });
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ error: "ID key wajib diisi." }, { status: 400 });
  }

  const { error } = await auth.admin
    .from("ai_provider_keys")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: "Gagal menghapus API key." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
