import { createClient } from "@supabase/supabase-js";

// Validasi variabel lingkungan
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export async function GET() {
  // Jika konfigurasi tidak lengkap, langsung kembalikan default
  if (!supabaseUrl || !supabaseAnonKey) {
    return new Response(JSON.stringify({ objectKey: "logo-default.webp" }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: logoData, error } = await supabase
      .from("branding_assets")
      .select("object_key")
      .eq("asset_type", "logo")
      .eq("is_active", true)
      .maybeSingle(); // Menggunakan maybeSingle untuk menghindari error jika tidak ada data

    if (logoData?.object_key) {
      return new Response(JSON.stringify({ objectKey: logoData.object_key }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ objectKey: "logo-default.webp" }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error API Branding:", e);
    return new Response(JSON.stringify({ objectKey: "logo-default.webp" }), {
      headers: { "Content-Type": "application/json" },
    });
  }
}