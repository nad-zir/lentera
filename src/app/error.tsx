"use client";

import { useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { AlertCircle, RefreshCw, Home } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Layout>
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
        <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mb-6">
          <AlertCircle className="w-10 h-10 text-red-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Terjadi Kesalahan</h2>
        <p className="text-slate-600 max-w-md mb-8">
          Maaf, terjadi kesalahan sistem saat memuat halaman ini.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => reset()}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-[var(--pk-primary)] text-white rounded-xl font-bold hover:opacity-90 transition-all shadow-lg"
          >
            <RefreshCw className="w-4 h-4" />
            Coba Lagi
          </button>
          <a
            href="/"
            className="flex items-center justify-center gap-2 px-6 py-3 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold hover:bg-slate-50 transition-all"
          >
            <Home className="w-4 h-4" />
            Kembali ke Beranda
          </a>
        </div>
      </div>
    </Layout>
  );
}
