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
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "student")
          .eq("is_active", true),
        admin
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .in("role", ["teacher", "principal"])
          .eq("is_active", true),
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
    const [classesRes, enrollmentsRes] = await Promise.all([
      admin
        .from("class_groups")
        .select(
          "id, name, is_active, grade_levels(code, label), homeroom:profiles!class_groups_homeroom_teacher_id_fkey(full_name)"
        )
        .eq("is_active", true)
        .order("name", { ascending: true }),
      admin
        .from("enrollments")
        .select("class_group_id")
        .eq("status", "active"),
    ]);

    if (classesRes.error) {
      return NextResponse.json(
        { error: classesRes.error.message },
        { status: 500 }
      );
    }

    const countByClass = new Map<string, number>();
    for (const row of enrollmentsRes.data ?? []) {
      countByClass.set(
        row.class_group_id,
        (countByClass.get(row.class_group_id) ?? 0) + 1
      );
    }

    const classes = (classesRes.data ?? []).map((row) => {
      const grade = Array.isArray(row.grade_levels)
        ? row.grade_levels[0]
        : row.grade_levels;
      const homeroom = Array.isArray(row.homeroom)
        ? row.homeroom[0]
        : row.homeroom;
      return {
        id: row.id,
        name: row.name,
        level: grade?.label || "PKBM",
        homeroomTeacher: homeroom?.full_name || "Belum ditentukan",
        studentCount: countByClass.get(row.id) ?? 0,
      };
    });

    return NextResponse.json({ classes });
  }

  if (scope === "students") {
    const [studentsRes, enrollmentsRes, classesRes] = await Promise.all([
      admin
        .from("profiles")
        .select(
          "id, full_name, is_active, created_at, student_profiles(student_number, gender, birth_date)"
        )
        .eq("role", "student")
        .order("full_name", { ascending: true }),
      admin
        .from("enrollments")
        .select("student_id, status, start_date, class_groups(name)")
        .eq("status", "active"),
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

    const enrollmentByStudent = new Map<
      string,
      { className: string; startDate: string }
    >();
    for (const enr of enrollmentsRes.data ?? []) {
      const cg = Array.isArray(enr.class_groups)
        ? enr.class_groups[0]
        : enr.class_groups;
      if (cg?.name) {
        enrollmentByStudent.set(enr.student_id, {
          className: cg.name,
          startDate: enr.start_date,
        });
      }
    }

    const students = (studentsRes.data ?? []).map((row) => {
      const sp = Array.isArray(row.student_profiles)
        ? row.student_profiles[0]
        : row.student_profiles;
      const enr = enrollmentByStudent.get(row.id);
      return {
        id: row.id,
        studentNumber: sp?.student_number || "-",
        fullName: row.full_name,
        classGroup: enr?.className || "Belum ditempatkan",
        isActive: row.is_active,
        history: enr
          ? [`Terdaftar di ${enr.className} (${enr.startDate})`]
          : [`Terdaftar di sistem (${row.created_at.slice(0, 10)})`],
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
          .from("profiles")
          .select(
            "id, full_name, email, role, teacher_profiles(employee_number)"
          )
          .in("role", ["teacher", "principal"])
          .eq("is_active", true)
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
      const tp = Array.isArray(row.teacher_profiles)
        ? row.teacher_profiles[0]
        : row.teacher_profiles;
      return {
        id: row.id,
        employeeNumber:
          tp?.employee_number || (row.role === "principal" ? "KEPSEK" : "-"),
        fullName: row.full_name,
        email: row.email,
        assignments: assignmentsByTeacher.get(row.id) ?? [],
      };
    });

    return NextResponse.json({
      teachers,
      subjectNames: (subjectsRes.data ?? []).map((s) => s.name),
      classNames: (classesRes.data ?? []).map((c) => c.name),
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

export async function DELETE(request: Request) {
  const auth = await requireAdminOrPrincipal(request);
  if (auth.error) return auth.error;
  if (auth.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya admin yang dapat menghapus akun non-admin." },
      { status: 403 }
    );
  }

  const admin = auth.admin;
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
