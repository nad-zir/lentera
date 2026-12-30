"use client";

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  AI_PROVIDER_PRESETS,
  maskApiKey,
  validateGeminiKeyInput,
  type AiProviderType,
} from "@/lib/validation/ai";
import {
  loadGeminiKeys,
  saveGeminiKeys,
  loadAiLogs,
  loadFreeAiEnabled,
  saveFreeAiEnabled,
  type GeminiKeyRecord,
  type AiGenerationLogRecord,
} from "@/lib/storage/ai-store";
import {
  Sparkles,
  KeyRound,
  Plus,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowUp,
  ArrowDown,
} from "lucide-react";

const ADMIN_ROLES: UserRole[] = ["admin"];

export default function AdminAiSettingsPage() {
  const [keys, setKeys] = useState<GeminiKeyRecord[]>([]);
  const [logs, setLogs] = useState<AiGenerationLogRecord[]>([]);
  const [label, setLabel] = useState("");
  const [provider, setProvider] = useState<AiProviderType>("google-gemini");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(
    AI_PROVIDER_PRESETS["google-gemini"].defaultBaseUrl
  );
  const [modelName, setModelName] = useState(
    AI_PROVIDER_PRESETS["google-gemini"].models[0].id
  );
  const [priority, setPriority] = useState(1);
  const [freeAiEnabled, setFreeAiEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const loadedKeys = [...loadGeminiKeys()].sort((a, b) => a.priority - b.priority);
    setKeys(loadedKeys);
    setPriority(loadedKeys.length + 1);
    setLogs(loadAiLogs());
    setFreeAiEnabled(loadFreeAiEnabled());

    let active = true;
    async function loadServerAiData() {
      const client = getSupabaseBrowserClient();
      if (!client) return;
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;

      const res = await fetch("/api/admin/ai-keys", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok || !active) return;
      const json = (await res.json()) as {
        logs?: AiGenerationLogRecord[];
      };
      if (active && Array.isArray(json.logs)) {
        setLogs(json.logs);
      }
    }
    loadServerAiData();
    return () => {
      active = false;
    };
  }, []);

  const handleProviderChange = (nextProvider: AiProviderType) => {
    setProvider(nextProvider);
    const preset = AI_PROVIDER_PRESETS[nextProvider];
    setBaseUrl(preset.defaultBaseUrl);
    setModelName(preset.models[0].id);
    if (!preset.requiresApiKey) {
      setApiKey("");
    }
  };

  const handleToggleFreeAi = () => {
    const next = !freeAiEnabled;
    setFreeAiEnabled(next);
    saveFreeAiEnabled(next);
    setNotice(
      next
        ? "FreeAI Cadangan diaktifkan sebagai fallback otomatis."
        : "FreeAI Cadangan dinonaktifkan."
    );
  };

  const handleAddKey = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const check = validateGeminiKeyInput({
      label,
      provider,
      apiKey,
      baseUrl,
      modelName,
      priority,
    });
    if (!check.ok) {
      setError(check.error);
      return;
    }

    const newRecord: GeminiKeyRecord = {
      id: `gkey-${Date.now()}`,
      label: check.data.label,
      provider: check.data.provider,
      keyPreview: maskApiKey(check.data.apiKey),
      baseUrl: check.data.baseUrl,
      modelName: check.data.modelName,
      priority: check.data.priority,
      isActive: true,
      lastStatus: "ready",
      createdAt: new Date().toISOString().slice(0, 16),
    };

    const updated = [...keys, newRecord]
      .sort((a, b) => a.priority - b.priority)
      .map((item, idx) => ({ ...item, priority: idx + 1 }));
    setKeys(updated);
    saveGeminiKeys(updated);
    setLabel("");
    setApiKey("");
    setPriority(updated.length + 1);
    setNotice(
      `Penyedia "${newRecord.label}" (${AI_PROVIDER_PRESETS[newRecord.provider].label}) berhasil ditambahkan.`
    );
  };

  const movePriority = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= keys.length) return;
    const copy = [...keys];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    const reindexed = copy.map((item, idx) => ({
      ...item,
      priority: idx + 1,
    }));
    setKeys(reindexed);
    saveGeminiKeys(reindexed);
  };

  const toggleActive = (id: string) => {
    const updated = keys.map((k) =>
      k.id === id ? { ...k, isActive: !k.isActive } : k
    );
    setKeys(updated);
    saveGeminiKeys(updated);
  };

  const removeKey = (id: string) => {
    const updated = keys
      .filter((k) => k.id !== id)
      .map((item, idx) => ({ ...item, priority: idx + 1 }));
    setKeys(updated);
    saveGeminiKeys(updated);
    setPriority(updated.length + 1);
  };

  const activeCount = keys.filter((k) => k.isActive).length;
  const activePreset = AI_PROVIDER_PRESETS[provider];

  return (
    <RoleGuard allowedRoles={ADMIN_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Sparkles className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Pengaturan Penyedia &amp; Model AI
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Atur Google AI Studio, FreeAI, atau penyedia OpenAI-compatible beserta Base URL, pilihan model, dan urutan prioritasnya.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleFreeAi}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  freeAiEnabled
                    ? "bg-blue-500/10 border-blue-500/30 text-blue-700"
                    : "bg-[var(--pk-background)] border-[var(--pk-border)] text-[var(--pk-muted)]"
                }`}
              >
                FreeAI Cadangan: {freeAiEnabled ? "Aktif" : "Nonaktif"}
              </button>
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                {activeCount} Penyedia Aktif
              </div>
            </div>
          </div>

          {notice && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {notice}
              </span>
              <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
                Tutup
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Form Tambah Penyedia AI */}
            <form
              onSubmit={handleAddKey}
              className="lg:col-span-2 bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4 h-fit"
            >
              <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[var(--pk-primary)]" />
                Tambah Penyedia / API Key AI
              </h2>

              <div>
                <label
                  htmlFor="ai-provider"
                  className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1"
                >
                  Penyedia API
                </label>
                <select
                  id="ai-provider"
                  value={provider}
                  onChange={(e) =>
                    handleProviderChange(e.target.value as AiProviderType)
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                >
                  <option value="google-gemini">
                    Google AI Studio (Gemini)
                  </option>
                  <option value="free-ai">FreeAI (Gratis Tanpa Key)</option>
                  <option value="openai-compatible">
                    OpenAI / Groq / OpenRouter / Custom
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="ai-label"
                  className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1"
                >
                  Label Rujukan
                </label>
                <input
                  id="ai-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Contoh: Google AI Akun 1 / Groq Cadangan"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                  required
                />
              </div>

              {activePreset.requiresApiKey && (
                <div>
                  <label
                    htmlFor="ai-key"
                    className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1"
                  >
                    API Key
                  </label>
                  <input
                    id="ai-key"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      provider === "google-gemini" ? "AIzaSy..." : "sk-..."
                    }
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-mono"
                    required
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="ai-base-url"
                  className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1"
                >
                  Base URL Endpoint
                </label>
                <input
                  id="ai-base-url"
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ai-model"
                    className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1"
                  >
                    Model ({activePreset.label.split(" ")[0]})
                  </label>
                  <select
                    id="ai-model"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-semibold"
                  >
                    {activePreset.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="ai-priority"
                    className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1"
                  >
                    Prioritas Awal
                  </label>
                  <input
                    id="ai-priority"
                    type="number"
                    min={1}
                    max={99}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-xs font-bold shadow-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Simpan Penyedia AI
              </button>
            </form>

            {/* Daftar Prioritas Penyedia AI (Bisa Diubah Urutannya) */}
            <div className="lg:col-span-3 bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4">
              <div>
                <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
                  Urutan Prioritas &amp; Cadangan ({keys.length})
                </h2>
                <p className="text-xs text-[var(--pk-muted)]">
                  Gunakan panah atas/bawah untuk mengatur penyedia mana yang dipakai lebih dulu sebelum berpindah ke cadangan.
                </p>
              </div>

              <div className="space-y-3">
                {keys.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[var(--pk-primary)] text-white text-[10px] font-bold">
                          Prioritas #{item.priority}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 text-[10px] font-bold">
                          {AI_PROVIDER_PRESETS[item.provider]?.label || item.provider}
                        </span>
                        <span className="text-sm font-bold text-[var(--pk-text)] truncate">
                          {item.label}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-[var(--pk-muted)]">
                        {item.keyPreview} • {item.modelName}
                      </p>
                      <p className="text-[11px] font-mono text-[var(--pk-muted)] truncate">
                        {item.baseUrl}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => movePriority(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Naikkan prioritas ${item.label}`}
                        className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] hover:text-[var(--pk-primary)] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePriority(idx, 1)}
                        disabled={idx === keys.length - 1}
                        aria-label={`Turunkan prioritas ${item.label}`}
                        className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] hover:text-[var(--pk-primary)] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(item.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                          item.isActive
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-slate-500/15 text-[var(--pk-muted)]"
                        }`}
                      >
                        {item.isActive ? "Aktif" : "Nonaktif"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeKey(item.id)}
                        aria-label={`Hapus ${item.label}`}
                        className="p-2 rounded-xl border border-[var(--pk-border)] text-[var(--pk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Audit Log Penggunaan AI */}
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-3">
            <h2 className="text-base font-display font-bold text-[var(--pk-text)]">
              Log Penggunaan AI Generator ({logs.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--pk-background)] border-b border-[var(--pk-border)] font-bold text-[var(--pk-muted)] uppercase">
                    <th className="p-3">Pengajar</th>
                    <th className="p-3">Fitur</th>
                    <th className="p-3">Topik</th>
                    <th className="p-3">Model / Rujukan</th>
                    <th className="p-3 pr-4 text-right">Status Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pk-border)]">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3 font-bold text-[var(--pk-text)]">{log.teacherName}</td>
                      <td className="p-3 text-[var(--pk-muted)]">{log.featureType}</td>
                      <td className="p-3 text-[var(--pk-text)]">{log.promptSummary}</td>
                      <td className="p-3 text-[var(--pk-muted)]">
                        {log.modelName} ({log.keyLabel})
                      </td>
                      <td className="p-3 pr-4 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold ${
                            log.status === "approved"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : log.status === "rejected"
                              ? "bg-red-500/15 text-red-600"
                              : "bg-amber-500/15 text-amber-600"
                          }`}
                        >
                          {log.status === "approved"
                            ? "Disetujui"
                            : log.status === "rejected"
                            ? "Ditolak"
                            : "Draft"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Layout>
    </RoleGuard>
  );
}
