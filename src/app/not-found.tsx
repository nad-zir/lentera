import { Layout } from "@/components/layout/layout";
import { Map, Home } from "lucide-react";

export default function NotFound() {
  return (
    <Layout>
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
        <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mb-6">
          <Map className="w-10 h-10 text-slate-400" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Halaman Tidak Ditemukan</h2>
        <p className="text-slate-600 max-w-md mb-8">
          Maaf, halaman yang Anda cari tidak ada atau telah dipindahkan.
        </p>
        <a
          href="/"
          className="flex items-center justify-center gap-2 px-6 py-3 bg-[var(--pk-primary)] text-white rounded-xl font-bold hover:opacity-90 transition-all shadow-lg"
        >
          <Home className="w-4 h-4" />
          Kembali ke Beranda
        </a>
      </div>
    </Layout>
  );
}
