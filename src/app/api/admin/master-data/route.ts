import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";

async function requireAdminOrPrincipal(request: Request) {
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

  if (
    !profile ||
    !profile.is_active ||
    (profile.role !== "admin" && profile.role !== "principal")
  ) {
    return {
      error: NextResponse.json(
        { error: "Akses ditolak." },
        { status: 403 }
      ),
    };
  }

  return { admin, role: profile.role as string, userId: userData.user.id };
}

export async function GET(request: Request) {
  const auth = await requireAdminOrPrincipal(request);
  if (auth.error) return auth.error;
  const admin = auth.admin;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope") || "overview";

  if (scope === "overview") {
    const [studentsRes, teachersRes, classesRes, subjectsRes, logsRes] =
      await Promise.all([
        admin
          .from("student_profiles")
          .select("id", { count: "exact", head: true }),
        admin
          .from("teacher_profiles")
          .select("id", { count: "exact", head: true }),
        admin
          .from("class_groups")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true),
        admin
          .from("subjects")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true),
        admin
          .from("audit_logs")
          .select("id, action, entity, created_at")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

    return NextResponse.json({
      stats: {
        students: studentsRes.count ?? 0,
        teachers: teachersRes.count ?? 0,
        classes: classesRes.count ?? 0,
        subjects: subjectsRes.count ?? 0,
      },
      activities: (logsRes.data ?? []).map((log) => ({
        id: log.id,
        title: `${log.action} (${log.entity})`,
        time: new Date(log.created_at).toLocaleString("id-ID"),
        type: log.entity,
      })),
    });
  }

  if (scope === "classes") {
    const [classesRes, studentProfilesRes] = await Promise.all([
      admin
        .from("class_groups")
        .select(
          "id, name, is_active, grade_levels(code, label), homeroom:profiles!class_groups_homeroom_teacher_id_fkey(full_name), homeroom_tp:teacher_profiles!class_groups_homeroom_teacher_profile_id_fkey(full_name)"
        )
        .eq("is_active", true)
        .order("name", { ascending: true }),
      admin
        .from("student_profiles")
        .select("class_group_id")
        .not("class_group_id", "is", null),
    ]);

    if (classesRes.error) {
      return NextResponse.json(
        { error: classesRes.error.message },
        { status: 500 }
      );
    }

    const countByClass = new Map<string, number>();
    for (const row of studentProfilesRes.data ?? []) {
      if (row.class_group_id) {
        countByClass.set(
          row.class_group_id,
          (countByClass.get(row.class_group_id) ?? 0) + 1
        );
      }
    }

    const classes = (classesRes.data ?? []).map((row) => {
      const grade = Array.isArray(row.grade_levels)
        ? row.grade_levels[0]
        : row.grade_levels;
      const homeroom = Array.isArray(row.homeroom)
        ? row.homeroom[0]
        : row.homeroom;
      const homeroomTp = Array.isArray(row.homeroom_tp)
        ? row.homeroom_tp[0]
        : row.homeroom_tp;
      return {
        id: row.id,
        name: row.name,
        level: grade?.label || "PKBM",
        homeroomTeacher:
          homeroom?.full_name || homeroomTp?.full_name || "Belum ditentukan",
        studentCount: countByClass.get(row.id) ?? 0,
      };
    });

    return NextResponse.json({ classes });
  }

  if (scope === "students") {
    const [studentsRes, classesRes] = await Promise.all([
      admin
        .from("student_profiles")
        .select(
          "id, profile_id, student_number, full_name, gender, birth_date, created_at, profiles(full_name, is_active), class_groups(name)"
        )
        .order("full_name", { ascending: true }),
      admin
        .from("class_groups")
        .select("id, name")
        .eq("is_active", true)
        .order("name", { ascending: true }),
    ]);

    if (studentsRes.error) {
      return NextResponse.json(
        { error: studentsRes.error.message },
        { status: 500 }
      );
    }

    const students = (studentsRes.data ?? []).map((row) => {
      const prof = Array.isArray(row.profiles)
        ? row.profiles[0]
        : row.profiles;
      const cg = Array.isArray(row.class_groups)
        ? row.class_groups[0]
        : row.class_groups;
      const className = cg?.name || "Belum ditempatkan";
      return {
        id: row.id,
        studentNumber: row.student_number || "-",
        fullName: prof?.full_name || row.full_name || "Siswa",
        gender: (row.gender as "L" | "P" | null) ?? null,
        birthDate: row.birth_date || "",
        classGroup: className,
        isActive: row.profile_id ? (prof?.is_active ?? true) : false,
        history: [
          row.profile_id
            ? `Akun aktif • ${className}`
            : `Belum aktivasi email • ${className}`,
        ],
      };
    });

    return NextResponse.json({
      students,
      classNames: (classesRes.data ?? []).map((c) => c.name),
    });
  }

  if (scope === "teachers") {
    const [teachersRes, assignmentsRes, subjectsRes, classesRes] =
      await Promise.all([
        admin
          .from("teacher_profiles")
          .select(
            "id, profile_id, employee_number, full_name, role, title, profiles(full_name, email, role)"
          )
          .order("full_name", { ascending: true }),
        admin
          .from("teaching_assignments")
          .select("id, teacher_id, subjects(name), class_groups(name)")
          .eq("is_active", true),
        admin
          .from("subjects")
          .select("name")
          .eq("is_active", true)
          .order("name", { ascending: true }),
        admin
          .from("class_groups")
          .select("name")
          .eq("is_active", true)
          .order("name", { ascending: true }),
      ]);

    if (teachersRes.error) {
      return NextResponse.json(
        { error: teachersRes.error.message },
        { status: 500 }
      );
    }

    const assignmentsByTeacher = new Map<
      string,
      { id: string; subject: string; classGroup: string }[]
    >();
    for (const a of assignmentsRes.data ?? []) {
      const subj = Array.isArray(a.subjects) ? a.subjects[0] : a.subjects;
      const cg = Array.isArray(a.class_groups)
        ? a.class_groups[0]
        : a.class_groups;
      const list = assignmentsByTeacher.get(a.teacher_id) ?? [];
      list.push({
        id: a.id,
        subject: subj?.name || "-",
        classGroup: cg?.name || "-",
      });
      assignmentsByTeacher.set(a.teacher_id, list);
    }

    const teachers = (teachersRes.data ?? []).map((row) => {
      const prof = Array.isArray(row.profiles)
        ? row.profiles[0]
        : row.profiles;
      const resolvedRole = prof?.role || row.role;
      return {
        id: row.id,
        employeeNumber:
          row.employee_number ||
          (resolvedRole === "principal" ? "KEPSEK" : "-"),
        fullName: prof?.full_name || row.full_name || "Guru",
        email: prof?.email || "Belum aktivasi email",
        assignments: row.profile_id
          ? (assignmentsByTeacher.get(row.profile_id) ?? [])
          : [],
      };
    });

    return NextResponse.json({
      teachers,
      subjectNames: (subjectsRes.data ?? []).map((s) => s.name),
      classNames: (classesRes.data ?? []).map((c) => c.name),
    });
  }

  if (scope === "subjects") {
    const { data: subjectsData, error: subjectsErr } = await admin
      .from("subjects")
      .select("id, code, name, description, is_active")
      .order("name", { ascending: true });

    if (subjectsErr) {
      return NextResponse.json({ error: subjectsErr.message }, { status: 500 });
    }

    return NextResponse.json({
      subjects: (subjectsData ?? []).map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        description: s.description || "",
        isActive: s.is_active,
      })),
    });
  }

  if (scope === "ai-logs") {
    if (auth.role !== "admin") {
      return NextResponse.json({ error: "Hanya admin yang dapat melihat log AI." }, { status: 403 });
    }
    const { data, error } = await admin
      .from("ai_generation_logs")
      .select(
        "id, teacher_id, model_name, feature_type, prompt_summary, result_preview, status, key_label, created_at, profiles(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({
      logs: (data ?? []).map((row) => {
        const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
        return {
          id: row.id,
          teacherName: prof?.full_name || "Guru",
          modelName: row.model_name,
          featureType: row.feature_type,
          promptSummary: row.prompt_summary,
          resultPreview: row.result_preview,
          status: row.status,
          keyLabel: row.key_label,
          createdAt: row.created_at,
        };
      }),
    });
  }

  if (scope === "registration-codes") {
    if (auth.role !== "admin") {
      return NextResponse.json({ error: "Hanya admin yang dapat melihat kode registrasi." }, { status: 403 });
    }
    const { data, error } = await admin
      .from("registration_codes")
      .select("id, role, description, valid_to, usage_limit, used_count, active, created_at")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({
      codes: (data ?? []).map((c) => ({
        id: c.id,
        role: c.role,
        description: c.description || "-",
        validTo: c.valid_to,
        usageLimit: c.usage_limit,
        usedCount: c.used_count,
        active: c.active,
        createdAt: c.created_at,
      })),
    });
  }

  if (scope === "users") {
    const { data: usersData, error: usersErr } = await admin
      .from("profiles")
      .select("id, full_name, email, role, is_active")
      .order("role", { ascending: true })
      .order("full_name", { ascending: true });

    if (usersErr) {
      return NextResponse.json({ error: usersErr.message }, { status: 500 });
    }

    return NextResponse.json({
      users: (usersData ?? []).map((u) => ({
        id: u.id,
        fullName: u.full_name,
        email: u.email,
        role: u.role,
        isActive: u.is_active,
      })),
    });
  }

  return NextResponse.json({ error: "Scope tidak dikenal." }, { status: 400 });
}

export async function POST(request: Request) {
  const auth = await requireAdminOrPrincipal(request);
  if (auth.error) return auth.error;
  if (auth.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin yang dapat menambahkan data." },
      { status: 403 }
    );
  }

  const admin = auth.admin;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const type = typeof body.type === "string" ? body.type : "";

  if (type === "student") {
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const studentNumber = typeof body.studentNumber === "string" ? body.studentNumber.trim() || null : null;
    const className = typeof body.classGroup === "string" ? body.classGroup.trim() : "";
    const gender = body.gender === "L" || body.gender === "P" ? body.gender : null;
    const birthDate = typeof body.birthDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.birthDate) ? body.birthDate : null;

    if (fullName.length < 2) {
      return NextResponse.json({ error: "Nama siswa minimal 2 karakter." }, { status: 400 });
    }

    let classGroupId: string | null = null;
    if (className) {
      const { data: cg } = await admin
        .from("class_groups")
        .select("id")
        .eq("name", className)
        .limit(1)
        .maybeSingle();
      classGroupId = cg?.id ?? null;
    }

    const { data: inserted, error } = await admin
      .from("student_profiles")
      .insert({
        profile_id: null,
        full_name: fullName,
        student_number: studentNumber,
        gender,
        birth_date: birthDate,
        class_group_id: classGroupId,
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ id: inserted.id }, { status: 201 });
  }

  if (type === "teacher") {
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const employeeNumber = typeof body.employeeNumber === "string" ? body.employeeNumber.trim() || null : null;
    const role = body.role === "principal" ? "principal" : "teacher";

    if (fullName.length < 2) {
      return NextResponse.json({ error: "Nama guru minimal 2 karakter." }, { status: 400 });
    }

    const { data: inserted, error } = await admin
      .from("teacher_profiles")
      .insert({
        profile_id: null,
        full_name: fullName,
        employee_number: employeeNumber,
        role,
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ id: inserted.id }, { status: 201 });
  }

  if (type === "user") {
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const role =
      body.role === "admin" || body.role === "principal" || body.role === "teacher" || body.role === "student"
        ? body.role
        : "student";
    const password =
      typeof body.password === "string" && body.password.length >= 8
        ? body.password
        : crypto.randomBytes(12).toString("hex") + "Aa1!";

    if (fullName.length < 2 || !email.includes("@")) {
      return NextResponse.json({ error: "Nama lengkap dan email valid wajib diisi." }, { status: 400 });
    }

    const { data: created, error: authErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });

    if (authErr || !created.user) {
      return NextResponse.json({ error: authErr?.message || "Gagal membuat akun." }, { status: 400 });
    }

    const userId = created.user.id;
    const { error: profErr } = await admin.from("profiles").upsert(
      { id: userId, full_name: fullName, email, role, is_active: true },
      { onConflict: "id" }
    );

    if (profErr) {
      return NextResponse.json({ error: profErr.message }, { status: 500 });
    }

    if (role === "student") {
      await admin.from("student_profiles").insert({ profile_id: userId, full_name: fullName });
    } else if (role === "teacher" || role === "principal") {
      await admin.from("teacher_profiles").insert({ profile_id: userId, full_name: fullName, role });
    }

    return NextResponse.json({ id: userId }, { status: 201 });
  }

  if (type === "registration-code") {
    const rawCode = typeof body.code === "string" ? body.code.trim() : "";
    const role = body.role === "teacher" ? "teacher" : "student";
    const description = typeof body.description === "string" ? body.description.trim() || null : null;
    const usageLimit =
      typeof body.usageLimit === "number" && body.usageLimit > 0
        ? Math.floor(body.usageLimit)
        : null;

    if (rawCode.length < 4) {
      return NextResponse.json({ error: "Kode pendaftaran minimal 4 karakter." }, { status: 400 });
    }

    const codeHash = crypto.createHash("sha256").update(rawCode).digest("hex");
    const { data: inserted, error } = await admin
      .from("registration_codes")
      .insert({
        role,
        code_hash: codeHash,
        description,
        usage_limit: usageLimit,
        active: true,
        created_by: auth.userId,
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json(
        { error: error.message.includes("duplicate") ? "Kode tersebut sudah ada." : error.message },
        { status: 400 }
      );
    }
    return NextResponse.json({ id: inserted.id }, { status: 201 });
  }

  if (type === "subject") {
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() || null : null;

    if (!code || name.length < 2) {
      return NextResponse.json({ error: "Kode dan nama mata pelajaran wajib diisi." }, { status: 400 });
    }

    const { data: inserted, error } = await admin
      .from("subjects")
      .insert({ code, name, description, is_active: true })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ id: inserted.id }, { status: 201 });
  }

  if (type === "assignment-batch") {
    const teacherProfileId = typeof body.teacherId === "string" ? body.teacherId : "";
    const subjectName = typeof body.subject === "string" ? body.subject.trim() : "";
    const classGroupsInput = Array.isArray(body.classGroups)
      ? body.classGroups.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      : [];

    if (!teacherProfileId || !subjectName || classGroupsInput.length === 0) {
      return NextResponse.json(
        { error: "Guru, mapel, dan minimal 1 kelas wajib dipilih." },
        { status: 400 }
      );
    }

    const [{ data: tp }, { data: subj }, { data: cgs }, { data: ay }] = await Promise.all([
      admin.from("teacher_profiles").select("id, profile_id").eq("id", teacherProfileId).maybeSingle(),
      admin.from("subjects").select("id").eq("name", subjectName).limit(1).maybeSingle(),
      admin.from("class_groups").select("id, name").in("name", classGroupsInput),
      admin.from("academic_years").select("id").eq("is_active", true).limit(1).maybeSingle(),
    ]);

    if (!tp) return NextResponse.json({ error: "Data guru tidak ditemukan." }, { status: 404 });
    if (!tp.profile_id) {
      return NextResponse.json(
        { error: "Guru ini belum mendaftar/aktivasi email akun. Minta guru daftar terlebih dahulu agar penugasan tersimpan ke akunnya." },
        { status: 400 }
      );
    }
    if (!subj || !cgs || cgs.length === 0 || !ay) {
      return NextResponse.json({ error: "Mapel, kelas, atau tahun ajaran aktif tidak ditemukan." }, { status: 400 });
    }

    const rowsToUpsert = cgs.map((cg) => ({
      teacher_id: tp.profile_id,
      subject_id: subj.id,
      class_group_id: cg.id,
      academic_year_id: ay.id,
      is_active: true,
    }));

    const { error } = await admin.from("teaching_assignments").upsert(rowsToUpsert, {
      onConflict: "teacher_id,subject_id,class_group_id,academic_year_id",
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ count: rowsToUpsert.length }, { status: 201 });
  }

  if (type === "assignment") {
    const teacherProfileId = typeof body.teacherId === "string" ? body.teacherId : "";
    const subjectName = typeof body.subject === "string" ? body.subject.trim() : "";
    const className = typeof body.classGroup === "string" ? body.classGroup.trim() : "";

    if (!teacherProfileId || !subjectName || !className) {
      return NextResponse.json({ error: "Guru, mapel, dan kelas wajib diisi." }, { status: 400 });
    }

    const [{ data: tp }, { data: subj }, { data: cg }, { data: ay }] = await Promise.all([
      admin.from("teacher_profiles").select("id, profile_id").eq("id", teacherProfileId).maybeSingle(),
      admin.from("subjects").select("id").eq("name", subjectName).limit(1).maybeSingle(),
      admin.from("class_groups").select("id").eq("name", className).limit(1).maybeSingle(),
      admin.from("academic_years").select("id").eq("is_active", true).limit(1).maybeSingle(),
    ]);

    if (!tp) return NextResponse.json({ error: "Data guru tidak ditemukan." }, { status: 404 });
    if (!tp.profile_id) {
      return NextResponse.json(
        { error: "Guru ini belum mendaftar/aktivasi email akun. Minta guru daftar terlebih dahulu agar penugasan tersimpan ke akunnya." },
        { status: 400 }
      );
    }
    if (!subj || !cg || !ay) {
      return NextResponse.json({ error: "Mapel, kelas, atau tahun ajaran aktif tidak ditemukan." }, { status: 400 });
    }

    const { data: inserted, error } = await admin
      .from("teaching_assignments")
      .insert({
        teacher_id: tp.profile_id,
        subject_id: subj.id,
        class_group_id: cg.id,
        academic_year_id: ay.id,
        is_active: true,
      })
      .select("id")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ id: inserted.id }, { status: 201 });
  }

  if (type === "import-students") {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) {
      return NextResponse.json({ error: "Data impor siswa kosong." }, { status: 400 });
    }

    const { data: allClasses } = await admin.from("class_groups").select("id, name");
    const classIdByName = new Map(
      (allClasses ?? []).map((c) => [c.name.trim().toLowerCase(), c.id])
    );

    let imported = 0;
    let failed = 0;
    for (const raw of rows) {
      if (!raw || typeof raw !== "object") {
        failed++;
        continue;
      }
      const r = raw as Record<string, unknown>;
      const fullName = typeof r.fullName === "string" ? r.fullName.replace(/^'+/, "").trim() : "";
      if (fullName.length < 2) {
        failed++;
        continue;
      }
      const rawNisn = typeof r.studentNumber === "string" ? r.studentNumber.replace(/\.0+$/, "").trim() : "";
      const studentNumber = rawNisn && rawNisn !== "-" ? rawNisn : null;
      const gender = r.gender === "L" || r.gender === "P" ? r.gender : null;
      const birthDate =
        typeof r.birthDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.birthDate.trim())
          ? r.birthDate.trim()
          : null;
      const className = typeof r.classGroup === "string" ? r.classGroup.trim().toLowerCase() : "";
      const classGroupId = classIdByName.get(className) ?? null;

      const { error } = await admin.from("student_profiles").insert({
        profile_id: null,
        full_name: fullName,
        student_number: studentNumber,
        gender,
        birth_date: birthDate,
        class_group_id: classGroupId,
      });

      if (error && studentNumber) {
        const { error: retryErr } = await admin.from("student_profiles").insert({
          profile_id: null,
          full_name: fullName,
          student_number: null,
          gender,
          birth_date: birthDate,
          class_group_id: classGroupId,
        });
        if (retryErr) failed++;
        else imported++;
      } else if (error) {
        failed++;
      } else {
        imported++;
      }
    }

    return NextResponse.json({ imported, failed }, { status: 201 });
  }

  if (type === "import-teachers") {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) {
      return NextResponse.json({ error: "Data impor guru kosong." }, { status: 400 });
    }

    let imported = 0;
    let failed = 0;
    for (const raw of rows) {
      if (!raw || typeof raw !== "object") {
        failed++;
        continue;
      }
      const r = raw as Record<string, unknown>;
      const rawName = typeof r.fullName === "string" ? r.fullName.trim() : "";
      const title = typeof r.title === "string" ? r.title.trim() : "";
      const fullName = title && !rawName.includes(title) ? `${rawName}, ${title}` : rawName;
      if (fullName.length < 2) {
        failed++;
        continue;
      }
      const rawNip = typeof r.employeeNumber === "string" ? r.employeeNumber.trim() : "";
      const employeeNumber = rawNip && rawNip !== "-" ? rawNip : null;
      const roleStr = typeof r.role === "string" ? r.role.toLowerCase() : "";
      const role = roleStr.includes("kepala") || roleStr === "principal" ? "principal" : "teacher";

      const { error } = await admin.from("teacher_profiles").insert({
        profile_id: null,
        full_name: fullName,
        employee_number: employeeNumber,
        role,
        title: title || null,
      });
      if (error) failed++;
      else imported++;
    }

    return NextResponse.json({ imported, failed }, { status: 201 });
  }

  return NextResponse.json({ error: "Tipe data tidak dikenal." }, { status: 400 });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminOrPrincipal(request);
  if (auth.error) return auth.error;
  if (auth.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin yang dapat mengubah data." },
      { status: 403 }
    );
  }

  const admin = auth.admin;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  if (body.type === "student") {
    const id = typeof body.id === "string" ? body.id : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const rawNisn = typeof body.studentNumber === "string" ? body.studentNumber.trim() : "";
    const studentNumber = rawNisn && rawNisn !== "-" ? rawNisn : null;
    const gender = body.gender === "L" || body.gender === "P" ? body.gender : null;
    const birthDate =
      typeof body.birthDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.birthDate.trim())
        ? body.birthDate.trim()
        : null;
    const className = typeof body.classGroup === "string" ? body.classGroup.trim() : "";

    if (!id || fullName.length < 2) {
      return NextResponse.json({ error: "ID dan nama siswa wajib valid." }, { status: 400 });
    }

    let classGroupId: string | null = null;
    if (className && className !== "Belum ditempatkan") {
      const { data: cg } = await admin
        .from("class_groups")
        .select("id")
        .eq("name", className)
        .limit(1)
        .maybeSingle();
      classGroupId = cg?.id ?? null;
    }

    const { data: existing, error: findErr } = await admin
      .from("student_profiles")
      .select("profile_id")
      .eq("id", id)
      .maybeSingle();

    if (findErr || !existing) {
      return NextResponse.json({ error: "Data siswa tidak ditemukan." }, { status: 404 });
    }

    const { error: updErr } = await admin
      .from("student_profiles")
      .update({
        full_name: fullName,
        student_number: studentNumber,
        gender,
        birth_date: birthDate,
        class_group_id: classGroupId,
      })
      .eq("id", id);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    if (existing.profile_id) {
      await admin
        .from("profiles")
        .update({ full_name: fullName })
        .eq("id", existing.profile_id);
    }

    return NextResponse.json({ updated: true });
  }

  if (body.type === "registration-code") {
    const id = typeof body.id === "string" ? body.id : "";
    const active = typeof body.active === "boolean" ? body.active : null;
    if (!id || active === null) {
      return NextResponse.json({ error: "Data pembaruan kode tidak valid." }, { status: 400 });
    }
    const { error } = await admin
      .from("registration_codes")
      .update({ active })
      .eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ updated: true });
  }

  if (body.type === "subject") {
    const id = typeof body.id === "string" ? body.id : "";
    const updates: Record<string, unknown> = {};
    if (typeof body.code === "string" && body.code.trim()) {
      updates.code = body.code.trim().toUpperCase();
    }
    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body.description === "string") {
      updates.description = body.description.trim() || null;
    }
    if (typeof body.isActive === "boolean") {
      updates.is_active = body.isActive;
    }

    if (!id || Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "Data pembaruan mapel tidak valid." }, { status: 400 });
    }

    const { error } = await admin.from("subjects").update(updates).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ updated: true });
  }

  return NextResponse.json({ error: "Tipe pembaruan tidak dikenal." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminOrPrincipal(request);
  if (auth.error) return auth.error;
  if (auth.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin yang dapat menghapus data." },
      { status: 403 }
    );
  }

  const admin = auth.admin;
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const id = searchParams.get("id");

  if (type === "student" && id) {
    const { error } = await admin.from("student_profiles").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: 1 });
  }

  if (type === "teacher" && id) {
    const { error } = await admin.from("teacher_profiles").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: 1 });
  }

  if (type === "registration-code" && id) {
    const { error } = await admin.from("registration_codes").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: 1 });
  }

  if (type === "assignment" && id) {
    const { error } = await admin.from("teaching_assignments").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: 1 });
  }

  if (type === "subject" && id) {
    const { error } = await admin.from("subjects").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: 1 });
  }

  if (type === "user" && id) {
    if (id === auth.userId) {
      return NextResponse.json(
        { error: "Tidak dapat menghapus akun Anda sendiri." },
        { status: 400 }
      );
    }
    const { error: delErr } = await admin.auth.admin.deleteUser(id);
    if (delErr) {
      const { error: profErr } = await admin.from("profiles").delete().eq("id", id);
      if (profErr) return NextResponse.json({ error: profErr.message }, { status: 400 });
    }
    return NextResponse.json({ deleted: 1 });
  }
  const { data: nonAdmins, error } = await admin
    .from("profiles")
    .select("id")
    .neq("role", "admin");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let deleted = 0;
  let failed = 0;
  const rows = nonAdmins ?? [];
  const batchSize = 10;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (p) => {
        const { error: delErr } = await admin.auth.admin.deleteUser(p.id);
        if (delErr) {
          const { error: profErr } = await admin
            .from("profiles")
            .delete()
            .eq("id", p.id);
          if (profErr) failed++;
          else deleted++;
        } else {
          deleted++;
        }
      })
    );
  }

  await admin.from("audit_logs").insert({
    actor_id: auth.userId,
    action: "bulk_delete_non_admin_users",
    entity: "profiles",
    metadata: { deleted, failed },
  });

  return NextResponse.json({ deleted, failed });
}
