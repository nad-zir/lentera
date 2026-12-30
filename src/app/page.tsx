"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    const isAuth = localStorage.getItem("user-authenticated") === "true";
    const role = localStorage.getItem("user-role") || "student";

    if (!isAuth) {
      router.replace("/auth/login");
    } else {
      if (role === "admin") router.replace("/admin");
      else if (role === "teacher") router.replace("/teacher");
      else router.replace("/student");
    }
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        <p className="text-sm font-medium text-slate-500">Memuat Sesi Pengguna...</p>
      </div>
    </div>
  );
}
