import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { getVerifiedApiAuth } from "@/lib/supabase/api-auth-cache";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const verified = await getVerifiedApiAuth(token);
  if (!verified) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, full_name, email, role, phone, avatar_key, is_active")
    .eq("id", verified.userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return NextResponse.json({ error: "Profil tidak ditemukan atau nonaktif." }, { status: 403 });
  }

  let detail: Record<string, unknown> = {};
  if (profile.role === "teacher" || profile.role === "principal") {
    const { data: tp } = await admin
      .from("teacher_profiles")
      .select("employee_number, gender, birth_date, title")
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (tp) {
      detail = {
        employeeNumber: tp.employee_number || "",
        gender: tp.gender || "",
        birthDate: tp.birth_date || "",
        title: tp.title || "",
      };
    }
  } else if (profile.role === "student") {
    const { data: sp } = await admin
      .from("student_profiles")
      .select("student_number, gender, birth_date")
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (sp) {
      detail = {
        studentNumber: sp.student_number || "",
        gender: sp.gender || "",
        birthDate: sp.birth_date || "",
      };
    }
  }

  if (profile.role === "teacher") {
    const { data: assignmentsData } = await admin
      .from("teaching_assignments")
      .select("id, subject_id, class_group_id, subjects(name), class_groups(name, grade_levels(label))")
      .eq("teacher_id", profile.id)
      .eq("is_active", true);

    const assignments = assignmentsData ?? [];
    const uniqueClassIds = Array.from(new Set(assignments.map((a) => a.class_group_id)));

    const [studentCountsRes, chaptersRes] =
      uniqueClassIds.length > 0
        ? await Promise.all([
            admin
              .from("student_profiles")
              .select("class_group_id")
              .in("class_group_id", uniqueClassIds),
            admin
              .from("chapters")
              .select("id, subject_id, class_group_id")
              .eq("teacher_id", profile.id),
          ])
        : [{ data: [] }, { data: [] }];

    const countByClass = new Map<string, number>();
    for (const s of studentCountsRes.data ?? []) {
      if (s.class_group_id) {
        countByClass.set(s.class_group_id, (countByClass.get(s.class_group_id) ?? 0) + 1);
      }
    }

    const chapterCountByKey = new Map<string, number>();
    const chapterCountBySubject = new Map<string, number>();
    for (const ch of chaptersRes.data ?? []) {
      if (ch.class_group_id) {
        const key = `${ch.subject_id}:${ch.class_group_id}`;
        chapterCountByKey.set(key, (chapterCountByKey.get(key) ?? 0) + 1);
      } else {
        chapterCountBySubject.set(
          ch.subject_id,
          (chapterCountBySubject.get(ch.subject_id) ?? 0) + 1
        );
      }
    }

    const classes = assignments.map((a) => {
      const subj = Array.isArray(a.subjects) ? a.subjects[0] : a.subjects;
      const cg = Array.isArray(a.class_groups) ? a.class_groups[0] : a.class_groups;
      const rawGl = cg?.grade_levels as { label?: string } | { label?: string }[] | null | undefined;
      const gl = Array.isArray(rawGl) ? rawGl[0] : rawGl;
      return {
        id: a.id,
        subjectId: a.subject_id,
        subject: subj?.name || "-",
        classGroup: cg?.name || "-",
        level: gl?.label || "PKBM",
        students: countByClass.get(a.class_group_id) ?? 0,
        chaptersCount:
          (chapterCountByKey.get(`${a.subject_id}:${a.class_group_id}`) ?? 0) +
          (chapterCountBySubject.get(a.subject_id) ?? 0),
      };
    });

    let totalStudents = 0;
    for (const cid of uniqueClassIds) {
      totalStudents += countByClass.get(cid) ?? 0;
    }

    return NextResponse.json({
      profile,
      detail,
      teacherData: {
        activeClassesCount: classes.length,
        totalStudents,
        classes,
      },
    });
  }

  if (profile.role === "student") {
    const { data: sp } = await admin
      .from("student_profiles")
      .select("student_number, class_group_id, class_groups(name, grade_levels(label))")
      .eq("profile_id", profile.id)
      .maybeSingle();

    const cg = sp && (Array.isArray(sp.class_groups) ? sp.class_groups[0] : sp.class_groups);
    const rawGl = cg?.grade_levels as { label?: string } | { label?: string }[] | null | undefined;
    const gl = Array.isArray(rawGl) ? rawGl[0] : rawGl;

    let subjectsCount = 0;
    if (sp?.class_group_id) {
      const { count } = await admin
        .from("teaching_assignments")
        .select("id", { count: "exact", head: true })
        .eq("class_group_id", sp.class_group_id)
        .eq("is_active", true);
      subjectsCount = count ?? 0;
    }

    return NextResponse.json({
      profile,
      detail,
      studentData: {
        studentNumber: sp?.student_number || "-",
        classGroup: cg?.name || "Belum ditempatkan",
        level: gl?.label || "PKBM",
        subjectsCount,
      },
    });
  }

  if (profile.role === "principal" || profile.role === "admin") {
    const [studentsRes, teachersRes, classesRes, subjectsRes] = await Promise.all([
      admin.from("student_profiles").select("id", { count: "exact", head: true }),
      admin.from("teacher_profiles").select("id", { count: "exact", head: true }),
      admin.from("class_groups").select("id", { count: "exact", head: true }).eq("is_active", true),
      admin.from("subjects").select("id", { count: "exact", head: true }).eq("is_active", true),
    ]);

    return NextResponse.json({
      profile,
      detail,
      overview: {
        students: studentsRes.count ?? 0,
        teachers: teachersRes.count ?? 0,
        classes: classesRes.count ?? 0,
        subjects: subjectsRes.count ?? 0,
      },
    });
  }

  return NextResponse.json({ profile, detail });
}

export async function PATCH(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const verified = await getVerifiedApiAuth(token);
  if (!verified) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() || null : null;
  const avatarKey =
    body.avatarKey === null
      ? null
      : typeof body.avatarKey === "string"
      ? body.avatarKey.trim() || null
      : undefined;
  const gender = body.gender === "L" || body.gender === "P" ? body.gender : null;
  const birthDate =
    typeof body.birthDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.birthDate.trim())
      ? body.birthDate.trim()
      : null;
  const employeeNumber =
    typeof body.employeeNumber === "string" ? body.employeeNumber.trim() || null : null;
  const title = typeof body.title === "string" ? body.title.trim() || null : null;

  if (fullName.length < 2) {
    return NextResponse.json({ error: "Nama lengkap minimal 2 karakter." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id, role")
    .eq("id", verified.userId)
    .maybeSingle();

  if (!existingProfile) {
    return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
  }

  const profileUpdates: Record<string, unknown> = {
    full_name: fullName,
    phone,
  };
  if (avatarKey !== undefined) {
    profileUpdates.avatar_key = avatarKey;
  }

  const { error: profErr } = await admin
    .from("profiles")
    .update(profileUpdates)
    .eq("id", verified.userId);

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 400 });
  }

  if (existingProfile.role === "teacher" || existingProfile.role === "principal") {
    const { data: tp } = await admin
      .from("teacher_profiles")
      .select("id")
      .eq("profile_id", verified.userId)
      .maybeSingle();

    if (tp) {
      await admin
        .from("teacher_profiles")
        .update({
          full_name: fullName,
          employee_number: employeeNumber,
          gender,
          birth_date: birthDate,
          title,
        })
        .eq("id", tp.id);
    } else {
      await admin.from("teacher_profiles").insert({
        profile_id: verified.userId,
        full_name: fullName,
        role: existingProfile.role,
        employee_number: employeeNumber,
        gender,
        birth_date: birthDate,
        title,
      });
    }
  } else if (existingProfile.role === "student") {
    await admin
      .from("student_profiles")
      .update({
        full_name: fullName,
        gender,
        birth_date: birthDate,
      })
      .eq("profile_id", verified.userId);
  }

  return NextResponse.json({ updated: true });
}
