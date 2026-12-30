import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  DEFAULT_BRANDING_ASSETS,
  generateSafeBrandingObjectKey,
  isValidBrandingAssetType,
  validateBrandingUpload,
  type BrandingAssetType,
} from "@/lib/validation/branding";
import {
  isR2Configured,
  resolveR2PublicUrl,
  uploadObjectToR2,
} from "@/lib/r2/client";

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
        { error: "Hanya admin yang dapat mengelola aset branding sekolah." },
        { status: 403 }
      ),
    };
  }

  return { admin, userId: userData.user.id };
}

export async function GET() {
  const defaults = Object.entries(DEFAULT_BRANDING_ASSETS).map(
    ([assetType, info]) => ({
      assetType,
      url: info.defaultUrl,
      storageProvider: "repo_default",
      isOverride: false,
    })
  );

  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({
      assets: defaults,
      r2Configured: isR2Configured(),
    });
  }

  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("branding_assets")
    .select("asset_type, storage_provider, object_key, version, metadata, updated_at")
    .eq("is_active", true);

  const merged = defaults.map((def) => {
    const match = (data || []).find((row) => row.asset_type === def.assetType);
    if (!match) return def;
    const r2Url = resolveR2PublicUrl(match.object_key);
    return {
      assetType: def.assetType,
      url: r2Url || def.url,
      storageProvider: match.storage_provider,
      objectKey: match.object_key,
      version: match.version,
      metadata: match.metadata,
      updatedAt: match.updated_at,
      isOverride: Boolean(r2Url),
    };
  });

  return NextResponse.json({
    assets: merged,
    r2Configured: isR2Configured(),
  });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: "Payload form-data tidak valid." },
      { status: 400 }
    );
  }

  const assetTypeRaw = formData.get("assetType");
  const file = formData.get("file");

  if (!isValidBrandingAssetType(assetTypeRaw)) {
    return NextResponse.json(
      { error: "Jenis aset branding tidak valid." },
      { status: 400 }
    );
  }

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Berkas gambar wajib dilampirkan." },
      { status: 400 }
    );
  }

  const check = validateBrandingUpload(file.type, file.size);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const objectKey = generateSafeBrandingObjectKey(assetTypeRaw, check.data.ext);
  const buffer = Buffer.from(await file.arrayBuffer());

  if (isR2Configured()) {
    const r2Result = await uploadObjectToR2(objectKey, buffer, file.type);
    if (!r2Result.ok) {
      return NextResponse.json(
        { error: r2Result.error || "Gagal mengunggah ke Cloudflare R2." },
        { status: 502 }
      );
    }
  }

  const { data: prevRows } = await auth.admin
    .from("branding_assets")
    .select("id, version")
    .eq("asset_type", assetTypeRaw)
    .order("version", { ascending: false })
    .limit(1);

  const nextVersion = (prevRows?.[0]?.version || 0) + 1;

  await auth.admin
    .from("branding_assets")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("asset_type", assetTypeRaw)
    .eq("is_active", true);

  const { data: inserted, error: insertError } = await auth.admin
    .from("branding_assets")
    .insert({
      asset_type: assetTypeRaw,
      storage_provider: isR2Configured() ? "cloudflare_r2" : "repo_default",
      object_key: objectKey,
      is_active: true,
      version: nextVersion,
      metadata: {
        mimeType: file.type,
        sizeBytes: file.size,
        originalName: file.name.slice(0, 120),
      },
      uploaded_by: auth.userId,
    })
    .select()
    .single();

  if (insertError) {
    return NextResponse.json(
      { error: "Gagal menyimpan metadata aset branding." },
      { status: 500 }
    );
  }

  await auth.admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "branding_asset_override",
    entity: "branding_assets",
    entity_id: inserted.id,
    metadata: {
      asset_type: assetTypeRaw,
      object_key: objectKey,
      version: nextVersion,
    },
  });

  return NextResponse.json(
    {
      asset: inserted,
      url:
        resolveR2PublicUrl(objectKey) ||
        DEFAULT_BRANDING_ASSETS[assetTypeRaw].defaultUrl,
    },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const assetTypeRaw = searchParams.get("assetType");
  if (!isValidBrandingAssetType(assetTypeRaw)) {
    return NextResponse.json(
      { error: "Jenis aset branding tidak valid." },
      { status: 400 }
    );
  }

  const assetType: BrandingAssetType = assetTypeRaw;
  await auth.admin
    .from("branding_assets")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("asset_type", assetType)
    .eq("is_active", true);

  await auth.admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "branding_asset_restore_default",
    entity: "branding_assets",
    metadata: { asset_type: assetType },
  });

  return NextResponse.json({
    ok: true,
    defaultUrl: DEFAULT_BRANDING_ASSETS[assetType].defaultUrl,
  });
}
