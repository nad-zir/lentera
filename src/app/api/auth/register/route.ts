import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  isValidRole,
  validateRegisterPayload,
} from "@/lib/validation/auth";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      {
        error:
          "Server autentikasi Supabase belum dikonfigurasi. Lengkapi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 503 }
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

  // Note: intentionally ignore any `role` field sent by the browser.
  // Role is determined strictly by the redeemed registration code in PostgreSQL.
  const validation = validateRegisterPayload({
    fullName: typeof body.fullName === "string" ? body.fullName : "",
    birthDate: typeof body.birthDate === "string" ? body.birthDate : "",
    email: typeof body.email === "string" ? body.email : "",
    password: typeof body.password === "string" ? body.password : "",
    registrationCode:
      typeof body.registrationCode === "string" ? body.registrationCode : "",
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { fullName, birthDate, email, password, registrationCode } =
    validation.data;

  const codeHash = crypto
    .createHash("sha256")
    .update(registrationCode)
    .digest("hex");

  const admin = createSupabaseAdminClient();

  try {
    // 1. Atomically validate & consume hashed registration code
    const { data: redeemedRows, error: redeemError } = await admin.rpc(
      "redeem_registration_code",
      { p_code_hash: codeHash }
    );

    if (redeemError || !Array.isArray(redeemedRows) || redeemedRows.length === 0) {
      return NextResponse.json(
        { error: "Kode registrasi tidak valid, kedaluwarsa, atau sudah mencapai batas penggunaan." },
        { status: 400 }
      );
    }

    const redeemed = redeemedRows[0] as { code_id: string; assigned_role: string };
    const assignedRole = redeemed.assigned_role;

    if (!isValidRole(assignedRole) || assignedRole === "admin") {
      return NextResponse.json(
        { error: "Role pada kode registrasi tidak diizinkan untuk pendaftaran mandiri." },
        { status: 400 }
      );
    }

    // 2. Create auth user (role is stored in profiles, NOT trusted from client)
    const { data: createdAuth, error: authError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
        user_metadata: {
          full_name: fullName,
        },
      });

    if (authError || !createdAuth.user) {
      return NextResponse.json(
        { error: authError?.message || "Gagal membuat akun pengguna." },
        { status: 400 }
      );
    }

    const userId = createdAuth.user.id;

    // 3. Assign verified role on profiles table
    const { error: profileError } = await admin
      .from("profiles")
      .upsert(
        {
          id: userId,
          full_name: fullName,
          email,
          role: assignedRole,
          is_active: true,
        },
        { onConflict: "id" }
      );

    if (profileError) {
      return NextResponse.json(
        { error: "Akun dibuat tetapi gagal menyimpan profil." },
        { status: 500 }
      );
    }

    // 4. Link existing unlinked master profile if matched, or create new role-specific profile
    if (assignedRole === "student") {
      const { data: existingStudent } = await admin
        .from("student_profiles")
        .select("id, class_group_id")
        .is("profile_id", null)
        .ilike("full_name", fullName.trim())
        .eq("birth_date", birthDate)
        .limit(1)
        .maybeSingle();

      if (existingStudent) {
        await admin
          .from("student_profiles")
          .update({ profile_id: userId, full_name: fullName.trim() })
          .eq("id", existingStudent.id);

        if (existingStudent.class_group_id) {
          const { data: ay } = await admin
            .from("academic_years")
            .select("id")
            .eq("is_active", true)
            .limit(1)
            .maybeSingle();
          if (ay) {
            await admin.from("enrollments").insert({
              student_id: userId,
              class_group_id: existingStudent.class_group_id,
              academic_year_id: ay.id,
              status: "active",
            });
          }
        }
      } else {
        await admin
          .from("student_profiles")
          .upsert(
            { profile_id: userId, full_name: fullName.trim(), birth_date: birthDate },
            { onConflict: "profile_id" }
          );
      }
    } else if (assignedRole === "teacher") {
      const { data: existingTeacher } = await admin
        .from("teacher_profiles")
        .select("id")
        .is("profile_id", null)
        .ilike("full_name", `%${fullName.trim()}%`)
        .limit(1)
        .maybeSingle();

      if (existingTeacher) {
        await admin
          .from("teacher_profiles")
          .update({ profile_id: userId })
          .eq("id", existingTeacher.id);
        await admin
          .from("class_groups")
          .update({ homeroom_teacher_id: userId })
          .eq("homeroom_teacher_profile_id", existingTeacher.id);
      } else {
        await admin
          .from("teacher_profiles")
          .upsert(
            { profile_id: userId, full_name: fullName.trim(), birth_date: birthDate },
            { onConflict: "profile_id" }
          );
      }
    }

    // 5. Audit log (never record password or raw registration code)
    await admin.from("audit_logs").insert({
      actor_id: userId,
      action: "self_register",
      entity: "profiles",
      entity_id: userId,
      metadata: {
        role: assignedRole,
        registration_code_id: redeemed.code_id,
      },
    });

    return NextResponse.json(
      {
        message: "Pendaftaran berhasil. Silakan periksa email Anda untuk verifikasi.",
        role: assignedRole,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat memproses pendaftaran." },
      { status: 500 }
    );
  }
}
