import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  DEFAULT_GEMINI_BASE_URL,
  validateAiGenerateRequest,
  type AiGenerateRequestInput,
  type AiProviderType,
} from "@/lib/validation/ai";

interface KeyCandidate {
  id?: string;
  label: string;
  provider: AiProviderType;
  apiKey: string;
  baseUrl: string;
  modelName: string;
}

interface StructuredQuestionDraft {
  questionType: "multiple_choice" | "short_answer" | "essay" | "custom";
  prompt: string;
  options: string[];
  answerKey: string;
  rubric: string;
  maxScore: number;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildEducationalSvgDataUrl(req: AiGenerateRequestInput): string {
  const safeSubject = escapeXml(req.subject.slice(0, 36));
  const safeTopic = escapeXml(req.topic.slice(0, 48));
  const safeObj = escapeXml(
    (req.objectives || "Memahami konsep dasar, contoh nyata, dan latihan mandiri").slice(0, 72)
  );

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#064e3b"/>
      <stop offset="55%" stop-color="#065f46"/>
      <stop offset="100%" stop-color="#047857"/>
    </linearGradient>
    <linearGradient id="card" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98"/>
      <stop offset="100%" stop-color="#f0fdf4" stop-opacity="0.96"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" rx="28" fill="url(#bg)"/>
  <circle cx="880" cy="75" r="95" fill="#fbbf24" fill-opacity="0.16"/>
  <circle cx="95" cy="485" r="120" fill="#34d399" fill-opacity="0.14"/>
  <rect x="44" y="38" width="180" height="32" rx="16" fill="#fbbf24"/>
  <text x="134" y="59" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#064e3b">${safeSubject}</text>
  <text x="44" y="110" font-family="system-ui, sans-serif" font-size="30" font-weight="800" fill="#ffffff">${safeTopic}</text>
  <text x="44" y="142" font-family="system-ui, sans-serif" font-size="14" fill="#d1fae5">Acuan: ${safeObj}</text>
  <rect x="44" y="176" width="264" height="270" rx="20" fill="url(#card)"/>
  <circle cx="92" cy="224" r="22" fill="#065f46"/>
  <text x="92" y="230" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="#ffffff">1</text>
  <text x="68" y="280" font-family="system-ui, sans-serif" font-size="18" font-weight="800" fill="#0f172a">Konsep Dasar</text>
  <text x="68" y="310" font-family="system-ui, sans-serif" font-size="13" fill="#475569">Definisi, istilah inti,</text>
  <text x="68" y="330" font-family="system-ui, sans-serif" font-size="13" fill="#475569">dan prinsip utama topik.</text>
  <rect x="68" y="366" width="216" height="50" rx="12" fill="#ecfdf5" stroke="#a7f3d0"/>
  <text x="176" y="396" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#065f46">Pahami Aturan Inti</text>
  <path d="M316 310 L342 310" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>
  <rect x="348" y="176" width="264" height="270" rx="20" fill="url(#card)"/>
  <circle cx="396" cy="224" r="22" fill="#059669"/>
  <text x="396" y="230" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="#ffffff">2</text>
  <text x="372" y="280" font-family="system-ui, sans-serif" font-size="18" font-weight="800" fill="#0f172a">Contoh Nyata</text>
  <text x="372" y="310" font-family="system-ui, sans-serif" font-size="13" fill="#475569">Langkah penyelesaian</text>
  <text x="372" y="330" font-family="system-ui, sans-serif" font-size="13" fill="#475569">kasus sehari-hari.</text>
  <rect x="372" y="366" width="216" height="50" rx="12" fill="#eff6ff" stroke="#bfdbfe"/>
  <text x="480" y="396" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1e40af">Amati Pola &amp; Langkah</text>
  <path d="M620 310 L646 310" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>
  <rect x="652" y="176" width="264" height="270" rx="20" fill="url(#card)"/>
  <circle cx="700" cy="224" r="22" fill="#d97706"/>
  <text x="700" y="230" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="#ffffff">3</text>
  <text x="676" y="280" font-family="system-ui, sans-serif" font-size="18" font-weight="800" fill="#0f172a">Latihan Mandiri</text>
  <text x="676" y="310" font-family="system-ui, sans-serif" font-size="13" fill="#475569">Uji pemahaman melalui</text>
  <text x="676" y="330" font-family="system-ui, sans-serif" font-size="13" fill="#475569">asesmen &amp; diskusi.</text>
  <rect x="676" y="366" width="216" height="50" rx="12" fill="#fef3c7" stroke="#fde68a"/>
  <text x="784" y="396" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#92400e">Refleksi &amp; Evaluasi</text>
  <text x="480" y="498" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#a7f3d0">PKBM Hasta Parama Widya • Draft Ilustrasi Pembelajaran AI</text>
</svg>`;

  const base64 = Buffer.from(svg, "utf-8").toString("base64");
  return `data:image/svg+xml;base64,${base64}`;
}

async function generateEducationalImageDataUrl(
  req: AiGenerateRequestInput
): Promise<string> {
  try {
    const visualPrompt = [
      `Educational textbook scientific diagram and labeled illustration about "${req.topic}"`,
      `for subject ${req.subject}`,
      req.objectives ? `covering ${req.objectives.slice(0, 120)}` : "",
      `clean white background, clear vector textbook style, detailed labeled visual diagram, high clarity, no watermark`,
    ]
      .filter(Boolean)
      .join(", ");

    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      visualPrompt
    )}?width=960&height=540&nologo=true`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const contentType = res.headers.get("content-type") || "image/jpeg";
      if (contentType.startsWith("image/")) {
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.byteLength > 2000) {
          return `data:${contentType.split(";")[0]};base64,${buffer.toString("base64")}`;
        }
      }
    }
  } catch {
    // Fallback ke ilustrasi SVG lokal jika layanan gambar tidak terjangkau
  }
  return buildEducationalSvgDataUrl(req);
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildDefaultStructuredQuestions(
  req: AiGenerateRequestInput
): StructuredQuestionDraft[] {
  const count = Math.max(1, Math.min(10, req.questionCount || 3));
  const qType = req.questionType || "multiple_choice";
  const list: StructuredQuestionDraft[] = [];

  for (let i = 1; i <= count; i += 1) {
    const resolvedType =
      qType === "custom"
        ? i === 1
          ? "multiple_choice"
          : i === 2
          ? "short_answer"
          : "essay"
        : qType;

    if (resolvedType === "multiple_choice") {
      const correctOption = `Konsep inti ${req.topic} sesuai prinsip utama`;
      const shuffledOptions = shuffleArray([
        correctOption,
        `Pernyataan kurang tepat 1`,
        `Pernyataan kurang tepat 2`,
        `Pernyataan kurang tepat 3`,
      ]);
      list.push({
        questionType: "multiple_choice",
        prompt: `[${req.subject}] Pertanyaan ${i} mengenai ${req.topic}: Manakah pernyataan yang paling tepat?`,
        options: shuffledOptions,
        answerKey: correctOption,
        rubric: "",
        maxScore: 5,
      });
    } else if (resolvedType === "short_answer") {
      list.push({
        questionType: "short_answer",
        prompt: `[${req.subject}] Isian singkat ${i}: Sebutkan istilah utama yang dibahas pada materi ${req.topic}!`,
        options: [],
        answerKey: req.topic,
        rubric: "",
        maxScore: 10,
      });
    } else {
      list.push({
        questionType: "essay",
        prompt: `[${req.subject}] Uraian ${i}: Jelaskan penerapan ${req.topic} dalam kehidupan sehari-hari beserta contohnya!`,
        options: [],
        answerKey: "",
        rubric: `Ketepatan definisi ${req.topic} (50%), kejelasan contoh penerapan (50%).`,
        maxScore: 20,
      });
    }
  }
  return list;
}

function buildGeminiPrompt(req: AiGenerateRequestInput): string {
  if (req.featureType === "material_draft") {
    return `PERAN AI:
Anda adalah penulis buku pelajaran profesional dan ahli dalam menyusun materi pembelajaran pendidikan. Tugas Anda adalah MENULIS ISI MATERI PEMBELAJARAN SECARA LANGSUNG, bukan membuat rancangan pembelajaran.

TUGAS UTAMA:
Buat materi pembelajaran berdasarkan mata pelajaran, kelas, topik, tujuan pembelajaran, dan parameter tambahan yang diberikan pengguna:
- Mata Pelajaran: ${req.subject}
- Kelas / Jenjang: ${req.classGroup || "PKBM"}
- Topik / Judul BAB: ${req.topic}
- Tujuan Pembelajaran: ${req.objectives || "-"}
- Ilustrasi Visual: ${req.includeIllustration !== false ? "Aktif (sertakan penanda [Ilustrasi: ...] di bagian pembahasan yang relevan)" : "Tidak aktif"}

ATURAN WAJIB:
1. Tulis pembahasan nyata mengenai topik yang diminta. Jangan memberikan penjelasan umum tentang pentingnya mempelajari topik tersebut.
2. Setiap subbab harus berisi pengetahuan, fakta, konsep, definisi, proses, karakteristik, atau penjelasan ilmiah yang relevan dengan topik.
3. Kembangkan materi berdasarkan pengetahuan yang benar dan sesuai tingkat pendidikan peserta didik.
4. Jangan menggunakan kalimat pengisi atau template generik.
5. Jangan mengganti pembahasan materi dengan instruksi kegiatan pembelajaran.
6. Jangan menulis judul utama, mata pelajaran, kelas, atau identitas materi karena sudah ditampilkan oleh aplikasi.
7. Gunakan subjudul (format ## dan ###) untuk mengorganisasi isi materi.
8. Jelaskan setiap subbab dalam beberapa paragraf yang saling berhubungan.
9. Sertakan contoh nyata dan ilustrasi pendukung apabila diminta.
10. Pastikan seluruh pembahasan benar-benar membahas topik dan memenuhi tujuan pembelajaran.

LARANGAN KERAS:
Jangan menghasilkan:
- Alur pembelajaran.
- RPP atau modul ajar.
- Tujuan pembelajaran sebagai isi materi.
- Petunjuk untuk guru atau tutor.
- Instruksi diskusi kelompok.
- Instruksi observasi atau presentasi.
- Kalimat seperti "konsep utama perlu dipahami secara bertahap".
- Kalimat seperti "hubungkan setiap langkah dengan tujuan pembelajaran".
- Kalimat seperti "diskusikan bersama tutor".
- Kalimat pengisi seperti "materi ini membantu peserta didik memahami konsep dasar".

STANDAR KUALITAS:
Jika topik yang diberikan adalah ATMOSFER, materi harus benar-benar membahas atmosfer (pengertian atmosfer, komposisi penyusun atmosfer, struktur dan lapisan atmosfer, karakteristik masing-masing lapisan, fungsi atmosfer bagi kehidupan di bumi, fenomena yang terjadi di atmosfer, hubungan atmosfer dengan cuaca dan iklim). Susun materi menyesuaikan topik "${req.topic}" secara mendalam.

FORMAT OUTPUT:
- Langsung dimulai dengan subjudul pembahasan pertama (## ...).
- Gunakan ## untuk subjudul utama dan ### untuk anak subjudul.
- Gunakan **tebal** untuk istilah penting, __garis bawah__ untuk penekanan definisi kunci, dan *miring* untuk istilah ilmiah/asing.
- Diikuti penjelasan dalam paragraf yang lengkap.
- Gunakan subjudul berikutnya sesuai urutan pembahasan.
- Gunakan daftar poin (- atau 1.) jika diperlukan.
- Akhiri dengan rangkuman materi (## Rangkuman).

VALIDASI SEBELUM MENGIRIM HASIL:
Pastikan:
1. Isi benar-benar membahas topik yang diminta.
2. Tidak ada kalimat template generik.
3. Tidak ada instruksi kegiatan belajar.
4. Tidak ada identitas atau judul utama.
5. Materi cukup lengkap sesuai parameter panjang dan kedalaman.
6. Seluruh penjelasan relevan dan tidak menyimpang dari topik.

OUTPUT AKHIR HARUS BERUPA ISI MATERI PEMBELAJARAN YANG SIAP DIBACA SISWA.`;
  }

  if (req.featureType === "illustration") {
    return [
      `Anda adalah desainer media visual edukasi PKBM.`,
      `Mata Pelajaran: ${req.subject}`,
      `Topik Materi: ${req.topic}`,
      req.objectives ? `Tujuan Pembelajaran: ${req.objectives}` : "",
      `Buat ringkasan penjelasan visual/diagram pembelajaran dalam 3 poin singkat agar guru dapat menyertakan gambar infografis ke materi.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (req.featureType === "questions") {
    return [
      `Anda adalah penyusun soal asesmen PKBM berbahasa Indonesia.`,
      `Mata Pelajaran: ${req.subject}`,
      `Topik/BAB: ${req.topic}`,
      `Jenis Soal: ${req.questionType || "multiple_choice"}`,
      `Jumlah Soal: ${req.questionCount || 3}`,
      req.objectives ? `Acuan TP: ${req.objectives}` : "",
      `Buat DRAFT soal lengkap dengan opsi jawaban (jika pilihan ganda, acak posisi kunci jawaban agar tersebar di A, B, C, dan D — jangan selalu A), kunci jawaban, serta rubrik singkat.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    `Cocokkan soal dan kunci jawaban berikut dengan jawaban siswa, lalu berikan nilai langsung.`,
    `Mata Pelajaran: ${req.subject}`,
    `Soal: ${req.topic}`,
    `Skor Maksimal: ${req.maxScore || 25}`,
    req.rubric ? `Kunci Jawaban / Kriteria Benar: ${req.rubric}` : "",
    `Jawaban Siswa: ${req.studentAnswer || ""}`,
    `Awali baris pertama dengan format persis: "Nilai: <angka> / ${req.maxScore || 25}", lalu jelaskan kecocokannya dalam 1-2 kalimat singkat.`,
  ]
    .filter(Boolean)
    .join("\n");
}

function buildDemoDraft(req: AiGenerateRequestInput): {
  text: string;
  recommendedScore?: number;
} {
  if (req.featureType === "material_draft") {
    return {
      text: [
        `[DRAFT MATERI — PERLU TINJAUAN GURU]`,
        `Mata Pelajaran: ${req.subject}`,
        `Topik: ${req.topic}`,
        req.objectives ? `Acuan TP: ${req.objectives}` : "",
        ``,
        `1. Pengantar`,
        `Materi "${req.topic}" membantu warga belajar memahami konsep dasar serta penerapannya dalam kehidupan sehari-hari.`,
        ``,
        `2. Penjelasan Inti`,
        `- Konsep utama pada ${req.topic} perlu dipahami secara bertahap mulai dari definisi hingga contoh konkret.`,
        `- Hubungkan setiap langkah penyelesaian dengan tujuan pembelajaran yang telah ditetapkan.`,
        ``,
        `3. Contoh Penerapan & Rangkuman`,
        `Diskusikan 1 studi kasus sederhana bersama tutor pada pertemuan daring/tatap muka, lalu catat poin penting sebagai bahan latihan.`,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }

  if (req.featureType === "illustration") {
    return {
      text: [
        `[KONSEP ILUSTRASI VISUAL — SIAP DISERTAKAN KE MATERI]`,
        `Infografis 3 langkah untuk topik "${req.topic}" (${req.subject}):`,
        `1. Konsep Dasar — Definisi & prinsip inti`,
        `2. Contoh Nyata — Penerapan langkah demi langkah`,
        `3. Latihan Mandiri — Refleksi dan evaluasi pemahaman`,
      ].join("\n"),
    };
  }

  if (req.featureType === "questions") {
    const questions = buildDefaultStructuredQuestions(req);
    const lines = [
      `[DRAFT SOAL (${questions.length} BUTIR) — SIAP DIMASUKKAN KE TUGAS]`,
      `Mapel: ${req.subject} | Topik: ${req.topic}`,
      ``,
    ];
    const letters = ["A", "B", "C", "D"];
    questions.forEach((q, idx) => {
      lines.push(`Soal ${idx + 1} (${q.questionType}): ${q.prompt}`);
      if (q.options.length > 0) {
        q.options.forEach((opt, oIdx) => {
          lines.push(`  ${letters[oIdx] || oIdx + 1}. ${opt}`);
        });
        const keyIndex = q.options.indexOf(q.answerKey);
        const keyLetter = keyIndex >= 0 ? `${letters[keyIndex]}. ` : "";
        lines.push(`Kunci: ${keyLetter}${q.answerKey}`);
      } else {
        if (q.answerKey) lines.push(`Kunci: ${q.answerKey}`);
      }
      if (q.rubric) lines.push(`Rubrik: ${q.rubric}`);
      lines.push("");
    });
    return { text: lines.join("\n") };
  }

  const max = req.maxScore || 25;
  const studentAns = (req.studentAnswer || "").trim().toLowerCase();
  const keyText = (req.rubric || req.topic || "").trim().toLowerCase();
  const keyTokens = keyText
    .split(/[^a-z0-9]+/i)
    .filter((w) => w.length >= 3);
  const matchedTokens = keyTokens.filter((w) => studentAns.includes(w));
  const matchRatio =
    keyTokens.length > 0
      ? matchedTokens.length / keyTokens.length
      : studentAns.length >= 20
      ? 0.8
      : 0.5;
  const recommended =
    studentAns.length === 0
      ? 0
      : Math.max(1, Math.min(max, Math.round(max * Math.max(0.35, matchRatio))));
  const statusLabel =
    recommended >= max * 0.8
      ? "Sangat Cocok"
      : recommended >= max * 0.5
      ? "Sebagian Cocok"
      : "Perlu Perbaikan";

  return {
    recommendedScore: recommended,
    text: [
      `Nilai: ${recommended} / ${max} (${statusLabel})`,
      `Kecocokan: ${
        keyTokens.length > 0
          ? `${matchedTokens.length} dari ${keyTokens.length} kata kunci sesuai dengan kunci jawaban.`
          : `Jawaban sudah dianalisis berdasarkan soal.`
      }`,
    ].join("\n"),
  };
}

function getEnvKeyCandidates(): KeyCandidate[] {
  const candidates: KeyCandidate[] = [];

  // 1. Dukungan AI_PROVIDER / AI_API_KEY / AI_BASE_URL / AI_MODEL (OpenAI-compatible / FreeAI / Gemini)
  const aiApiKey = (process.env.AI_API_KEY || "").trim();
  const aiBaseUrl = (process.env.AI_BASE_URL || "").trim().replace(/\/+$/, "");
  const aiModel = (process.env.AI_MODEL || "gemini-2.5-flash").trim();
  const rawAiProvider = (process.env.AI_PROVIDER || "").trim().toLowerCase();

  if (aiApiKey) {
    const mappedProvider: AiProviderType =
      rawAiProvider === "google-gemini" || rawAiProvider === "gemini"
        ? "google-gemini"
        : rawAiProvider === "free-ai"
        ? "free-ai"
        : "openai-compatible";

    candidates.push({
      label: "Env AI_API_KEY",
      provider: mappedProvider,
      apiKey: aiApiKey,
      baseUrl:
        aiBaseUrl ||
        (mappedProvider === "google-gemini"
          ? DEFAULT_GEMINI_BASE_URL
          : "https://api.openai.com/v1"),
      modelName: aiModel,
    });
  }

  // 2. Dukungan GEMINI_API_KEYS / GEMINI_API_KEY
  const baseUrl = (process.env.GEMINI_BASE_URL || DEFAULT_GEMINI_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  const multi = process.env.GEMINI_API_KEYS || "";
  if (multi.trim()) {
    multi
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
      .forEach((apiKey, idx) => {
        candidates.push({
          label: `Env Key #${idx + 1}`,
          provider: "google-gemini",
          apiKey,
          baseUrl,
          modelName: "gemini-2.5-flash",
        });
      });
  }
  const single = (process.env.GEMINI_API_KEY || "").trim();
  if (single && !candidates.some((c) => c.apiKey === single)) {
    candidates.push({
      label: "Env GEMINI_API_KEY",
      provider: "google-gemini",
      apiKey: single,
      baseUrl,
      modelName: "gemini-2.5-flash",
    });
  }
  return candidates;
}

async function callProviderWithFallback(
  candidates: KeyCandidate[],
  prompt: string
): Promise<{
  text: string;
  modelName: string;
  keyLabel: string;
  provider: AiProviderType;
} | null> {
  for (const candidate of candidates) {
    try {
      const base = (candidate.baseUrl || DEFAULT_GEMINI_BASE_URL).replace(/\/+$/, "");

      if (candidate.provider === "free-ai") {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25000);
        const res = await fetch(`${base}/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              {
                role: "system",
                content:
                  "Anda adalah penulis buku pelajaran profesional berbahasa Indonesia yang akurat, mendalam, dan terstruktur.",
              },
              { role: "user", content: prompt },
            ],
            model: candidate.modelName || "openai",
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const text = (await res.text()).trim();
        if (text) {
          return {
            text,
            modelName: candidate.modelName || "openai",
            keyLabel: candidate.label,
            provider: "free-ai",
          };
        }
        continue;
      }

      if (candidate.provider === "openai-compatible") {
        const res = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${candidate.apiKey}`,
          },
          body: JSON.stringify({
            model: candidate.modelName || "gpt-4o-mini",
            messages: [
              {
                role: "system",
                content:
                  "Anda adalah penulis buku pelajaran profesional berbahasa Indonesia yang akurat, mendalam, dan terstruktur.",
              },
              { role: "user", content: prompt },
            ],
            temperature: 0.5,
          }),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim() || "";
        if (text) {
          return {
            text,
            modelName: candidate.modelName,
            keyLabel: candidate.label,
            provider: "openai-compatible",
          };
        }
        continue;
      }

      const endpoint = `${base}/models/${encodeURIComponent(
        candidate.modelName
      )}:generateContent?key=${encodeURIComponent(candidate.apiKey)}`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.5, maxOutputTokens: 4096 },
        }),
      });

      if (!res.ok) continue;

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("\n")
          .trim() || "";

      if (text) {
        return {
          text,
          modelName: candidate.modelName,
          keyLabel: candidate.label,
          provider: "google-gemini",
        };
      }
    } catch {
      // Lanjut ke penyedia/key cadangan berikutnya sesuai urutan prioritas
    }
  }
  return null;
}

async function callFreeAiFallback(prompt: string): Promise<{
  text: string;
  modelName: string;
  keyLabel: string;
  provider: "free-ai";
} | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          {
            role: "system",
            content:
              "Anda adalah penulis buku pelajaran profesional berbahasa Indonesia yang akurat, mendalam, dan terstruktur.",
          },
          { role: "user", content: prompt },
        ],
        model: "openai",
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const text = (await res.text()).trim();
    if (!text) return null;
    return {
      text,
      modelName: "FreeAI (Pollinations)",
      keyLabel: "FreeAI Tanpa Key",
      provider: "free-ai",
    };
  } catch {
    return null;
  }
}

function extractRecommendedScore(text: string, maxScore: number): number | undefined {
  const match = text.match(/(?:Nilai|Rekomendasi\s+Skor)\s*:\s*(\d+(?:\.\d+)?)/i);
  if (!match) return undefined;
  const parsed = Math.round(Number(match[1]));
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(0, Math.min(maxScore, parsed));
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const useFreeAi = body.useFreeAi !== false;

  const check = validateAiGenerateRequest({
    featureType: body.featureType as AiGenerateRequestInput["featureType"],
    subject: typeof body.subject === "string" ? body.subject : "",
    classGroup: typeof body.classGroup === "string" ? body.classGroup : "",
    topic: typeof body.topic === "string" ? body.topic : "",
    objectives: typeof body.objectives === "string" ? body.objectives : "",
    includeIllustration: body.includeIllustration !== false,
    questionType:
      typeof body.questionType === "string"
        ? (body.questionType as AiGenerateRequestInput["questionType"])
        : "multiple_choice",
    questionCount: Number(body.questionCount ?? 3),
    rubric: typeof body.rubric === "string" ? body.rubric : "",
    studentAnswer:
      typeof body.studentAnswer === "string" ? body.studentAnswer : "",
    maxScore: Number(body.maxScore ?? 25),
  });

  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  let candidates: KeyCandidate[] = [];
  let teacherId: string | null = null;

  if (isSupabaseServerConfigured()) {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!token) {
      return NextResponse.json(
        { error: "Autentikasi diperlukan untuk menggunakan AI Generator." },
        { status: 401 }
      );
    }

    const userClient = createSupabaseUserClient(token);
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("role, is_active")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      return NextResponse.json({ error: "Akun tidak aktif." }, { status: 403 });
    }

    if (
      profile.role === "student" &&
      check.data.featureType !== "grading_assist"
    ) {
      return NextResponse.json(
        { error: "Hanya guru atau admin yang dapat menggunakan fitur ini." },
        { status: 403 }
      );
    }

    if (
      profile.role !== "teacher" &&
      profile.role !== "admin" &&
      profile.role !== "student"
    ) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    if (profile.role === "teacher" || profile.role === "admin") {
      teacherId = userData.user.id;
    }

    const { data: dbKeys } = await admin
      .from("ai_provider_keys")
      .select("id, label, provider, api_key_secret, base_url, model_name")
      .eq("is_active", true)
      .order("priority", { ascending: true });

    if (dbKeys && dbKeys.length > 0) {
      candidates = dbKeys.map((k) => ({
        id: k.id,
        label: k.label,
        provider: (k.provider as AiProviderType) || "google-gemini",
        apiKey: k.api_key_secret || "",
        baseUrl: k.base_url || DEFAULT_GEMINI_BASE_URL,
        modelName: k.model_name || "gemini-2.5-flash",
      }));
    }
  }

  candidates = [...candidates, ...getEnvKeyCandidates()];
  const prompt = buildGeminiPrompt(check.data);

  const geminiResult =
    candidates.length > 0
      ? await callProviderWithFallback(candidates, prompt)
      : null;

  const freeAiResult =
    !geminiResult && useFreeAi ? await callFreeAiFallback(prompt) : null;

  const demoFallback = buildDemoDraft(check.data);

  const finalResult = geminiResult ||
    freeAiResult || {
      text: demoFallback.text,
      modelName: "gemini-2.5-flash (simulasi)",
      keyLabel: "Mode Simulasi Lokal",
      provider: "google-gemini" as const,
    };

  const imageDataUrl = undefined;

  const structuredQuestions =
    check.data.featureType === "questions"
      ? buildDefaultStructuredQuestions(check.data)
      : undefined;

  const recommendedScore =
    check.data.featureType === "grading_assist"
      ? extractRecommendedScore(finalResult.text, check.data.maxScore || 25) ??
        demoFallback.recommendedScore
      : undefined;

  if (isSupabaseServerConfigured() && teacherId) {
    const admin = createSupabaseAdminClient();
    await admin.from("ai_generation_logs").insert({
      teacher_id: teacherId,
      provider: "google-gemini",
      model_name: finalResult.modelName,
      feature_type: check.data.featureType,
      prompt_summary: `${check.data.subject} — ${check.data.topic}`,
      result_preview: finalResult.text.slice(0, 400),
      status: "draft",
      key_label: finalResult.keyLabel,
    });
  }

  return NextResponse.json({
    draft: finalResult.text,
    modelName: finalResult.modelName,
    keyLabel: finalResult.keyLabel,
    provider: finalResult.provider,
    imageDataUrl,
    structuredQuestions,
    recommendedScore,
  });
}
