import React, { useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderUp,
  Globe,
  Instagram,
  KeyRound,
  Loader2,
  MessageSquareText,
  Music2,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { BrandProfile, SetupStatus, SourceItem } from "../../shared/types.ts";
import { api } from "../api.ts";

interface OnboardingWizardProps {
  setupStatus: SetupStatus | null;
  onSetupUpdated: (status: SetupStatus) => void;
  onComplete: (brand: BrandProfile, firstIdea?: { title: string; format: "reel" | "carousel" | "post" }) => void;
  onCancel?: () => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  setupStatus,
  onSetupUpdated,
  onComplete,
  onCancel,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Step 1: API & Extras
  const [geminiKey, setGeminiKey] = useState("");
  const [monidKey, setMonidKey] = useState("");
  const [voiceStudioUrl, setVoiceStudioUrl] = useState(
    setupStatus?.voiceStudioUrl || "http://localhost:3900",
  );

  // Step 2: Brand Name, Handles & Sources
  const [brandName, setBrandName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [tiktokHandle, setTiktokHandle] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [enabledSources, setEnabledSources] = useState<
    Array<"web" | "local" | "tiktok" | "instagram">
  >(["web", "local"]);
  const [ingestedSources, setIngestedSources] = useState<SourceItem[]>([]);
  const [socialUrl, setSocialUrl] = useState("");
  const [socialNotes, setSocialNotes] = useState("");
  const [socialPlatform, setSocialPlatform] = useState<"tiktok" | "instagram">("tiktok");

  // Step 3: Conversational AI Brand Discovery
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [chatInput, setChatInput] = useState("");
  const [readyToFinish, setReadyToFinish] = useState(false);
  const [suggestedProfile, setSuggestedProfile] = useState<Partial<BrandProfile> | null>(null);
  const [initialIdeas, setInitialIdeas] = useState<
    Array<{ title: string; hook: string; format: "reel" | "carousel" | "post" }>
  >([]);

  const toggleSource = (src: "web" | "local" | "tiktok" | "instagram") => {
    setEnabledSources((prev) =>
      prev.includes(src) ? prev.filter((item) => item !== src) : [...prev, src],
    );
  };

  const handleSaveKeys = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.saveSetupKeys({
        geminiApiKey: geminiKey || undefined,
        monidApiKey: monidKey || undefined,
        voiceStudioUrl: voiceStudioUrl || undefined,
        testConnection: Boolean(geminiKey.trim()),
      });
      onSetupUpdated(res.status);
      setGeminiKey("");
      setMonidKey("");
      setNotice("Credenciales verificadas y guardadas localmente en .env (permisos 0600).");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrapBrowser = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.bootstrapBrowser();
      onSetupUpdated(res.status);
      setNotice("Motor de renderizado Remotion listo.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleInstallVoiceStudio = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.installVoiceStudio();
      onSetupUpdated(res.status);
      setNotice(res.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleScanWeb = async () => {
    if (!websiteUrl.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { source } = await api.ingestWeb(websiteUrl.trim());
      setIngestedSources((prev) => [source, ...prev]);
      if (!brandName.trim()) {
        setBrandName(source.title.split(/[|\-–]/)[0]?.trim() || "");
      }
      setNotice(`Extraído de la web: "${source.title}" (${source.images.length} imágenes).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleAddSocial = async () => {
    if (!socialUrl.trim() && !socialNotes.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { source } = await api.ingestSocial({
        platform: socialPlatform,
        url: socialUrl.trim() || undefined,
        notesOrCaption: socialNotes.trim() || undefined,
      });
      setIngestedSources((prev) => [source, ...prev]);
      setSocialUrl("");
      setSocialNotes("");
      setNotice(`Referencia de ${socialPlatform} agregada.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFiles = async (
    files: FileList | null,
    category: "videos" | "photos" | "music",
  ) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const { source } = await api.uploadLocalFile({
          file,
          category,
          brandSlug: brandName || "nueva-marca",
        });
        if (source) setIngestedSources((prev) => [source, ...prev]);
      }
      setNotice(`${files.length} archivo(s) cargado(s) en ${category}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const startInterview = async () => {
    setStep(3);
    setBusy(true);
    setError(null);
    try {
      const res = await api.onboardingChat({
        brandName: brandName.trim() || "Mi Marca",
        websiteUrl: websiteUrl.trim() || undefined,
        enabledSources,
        ingestedSources,
        messages: [],
      });
      setMessages([{ role: "assistant", content: res.assistantMessage }]);
      setReadyToFinish(res.readyToFinish);
      if (res.suggestedProfile) setSuggestedProfile(res.suggestedProfile);
      if (res.initialIdeas) setInitialIdeas(res.initialIdeas);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const sendInterviewReply = async () => {
    if (!chatInput.trim() || busy) return;
    const nextMessages = [...messages, { role: "user" as const, content: chatInput.trim() }];
    setMessages(nextMessages);
    setChatInput("");
    setBusy(true);
    setError(null);
    try {
      const res = await api.onboardingChat({
        brandName: brandName.trim() || "Mi Marca",
        websiteUrl: websiteUrl.trim() || undefined,
        enabledSources,
        ingestedSources,
        messages: nextMessages,
      });
      setMessages([...nextMessages, { role: "assistant", content: res.assistantMessage }]);
      setReadyToFinish(res.readyToFinish);
      if (res.suggestedProfile) setSuggestedProfile(res.suggestedProfile);
      if (res.initialIdeas) setInitialIdeas(res.initialIdeas);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const finishAndCreateBrand = async (
    chosenIdea?: { title: string; format: "reel" | "carousel" | "post" },
  ) => {
    setBusy(true);
    setError(null);
    try {
      const { brand } = await api.createBrand({
        name: suggestedProfile?.name || brandName.trim() || "Mi Marca",
        tagline: suggestedProfile?.tagline || ingestedSources[0]?.description || "",
        niche: suggestedProfile?.niche || "",
        audience: suggestedProfile?.audience || "",
        tone: suggestedProfile?.tone || "Cercano, claro y directo",
        guardrails: suggestedProfile?.guardrails || "",
        freeShippingNote: suggestedProfile?.freeShippingNote || "",
        websiteUrl: websiteUrl.trim(),
        instagramHandle: instagramHandle.trim() || suggestedProfile?.instagramHandle || "",
        tiktokHandle: tiktokHandle.trim() || suggestedProfile?.tiktokHandle || "",
        whatsappNumber: whatsappNumber.trim() || suggestedProfile?.whatsappNumber || "",
        accentColor: suggestedProfile?.accentColor || "#FF3B6B",
        highlightColor: suggestedProfile?.highlightColor || "#FFE600",
        defaultBackground: suggestedProfile?.defaultBackground || "studio-paper",
        enabledSources,
        sources: ingestedSources,
        onboarded: true,
      });
      onComplete(brand, chosenIdea);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--rf-ground)] px-4 py-10">
      <div className="mx-auto max-w-4xl">
        {/* Header — Impeccable craft: no noisy eyebrow kicker above H1 */}
        <div className="mb-8 flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-[var(--rf-ink)]">
              Configura tu estudio y tu marca
            </h1>
            <p className="mt-1 text-sm text-[var(--rf-muted)]">
              Conecta tu API una sola vez y la IA adaptará guiones, diseño visual y captions a tu negocio.
            </p>
          </div>
          {onCancel ? (
            <button
              onClick={onCancel}
              className="rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-4 py-2 text-xs font-semibold text-[var(--rf-ink)] hover:bg-[var(--rf-surface-subtle)]"
            >
              Volver al estudio
            </button>
          ) : null}
        </div>

        {/* Stepper */}
        <div className="mb-6 grid grid-cols-3 gap-3">
          {[
            { n: 1 as const, label: "1. API y motor local", icon: KeyRound },
            { n: 2 as const, label: "2. Fuentes de tu marca", icon: Globe },
            { n: 3 as const, label: "3. Entrevista IA", icon: MessageSquareText },
          ].map(({ n, label, icon: Icon }) => (
            <button
              key={n}
              onClick={() => (n < step ? setStep(n) : undefined)}
              className={`flex items-center gap-2 rounded-[12px] border px-4 py-3 text-left text-xs font-semibold ${
                step === n
                  ? "border-[var(--rf-ink)] bg-[var(--rf-ink)] text-white"
                  : step > n
                    ? "border-emerald-600/30 bg-emerald-50 text-emerald-900"
                    : "border-[var(--rf-border)] bg-[var(--rf-surface)] text-[var(--rf-muted)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {notice ? (
          <div className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
            {notice}
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
            {error}
          </div>
        ) : null}

        {/* STEP 1 */}
        {step === 1 ? (
          <div className="space-y-5 rounded-[16px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[#18141F]/10 bg-[#FAF7F2] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Motor de Video Remotion</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      setupStatus?.remotionBrowserReady
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {setupStatus?.remotionBrowserReady ? "Listo" : "Pendiente"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6B6178]">
                  Render local H.264 1080×1920 y PNGs 4:5 / 1:1 en tu equipo (Node {setupStatus?.nodeVersion}).
                </p>
                {!setupStatus?.remotionBrowserReady ? (
                  <button
                    disabled={busy}
                    onClick={handleBootstrapBrowser}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#18141F] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                  >
                    <Download className="h-3.5 w-3.5" /> Instalar motor automáticamente
                  </button>
                ) : null}
              </div>

              <div className="rounded-2xl border border-[#18141F]/10 bg-[#FAF7F2] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">VoiceStudio Local (Opcional)</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      setupStatus?.voiceStudioRunning
                        ? "bg-emerald-100 text-emerald-800"
                        : setupStatus?.voiceStudioInstalled
                          ? "bg-amber-100 text-amber-800"
                          : "bg-zinc-200 text-zinc-700"
                    }`}
                  >
                    {setupStatus?.voiceStudioRunning
                      ? "Activo"
                      : setupStatus?.voiceStudioInstalled
                        ? "Instalado (apagado)"
                        : "No instalado"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6B6178]">
                  Clonación de voz 100% local en Apple Silicon ($0/mes).
                </p>
                {!setupStatus?.voiceStudioInstalled ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a
                      href="https://voicestudio.sh"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#18141F] bg-white px-3 py-1.5 text-xs font-bold text-[#18141F] hover:bg-[#FFE600]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Descargar VoiceStudio
                    </a>
                    <button
                      disabled={busy}
                      onClick={handleInstallVoiceStudio}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#18141F]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#6B6178] hover:text-[#18141F]"
                    >
                      Ver guía
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#FF3B6B]/25 bg-[#FFF6F8] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#18141F]">
                    Conectar Google AI Studio (Gemini API)
                  </h2>
                  <p className="text-xs text-[#6B6178]">
                    Activa entrevista IA, guiones virales, voz expresiva (Gemini 3.8 TTS) y subtítulos palabra por palabra.
                  </p>
                </div>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#FF3B6B] border border-[#FF3B6B]/30 hover:bg-[#FF3B6B] hover:text-white"
                >
                  Obtener API Key gratis <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#18141F]">
                    GEMINI_API_KEY {setupStatus?.geminiConfigured ? "✓ (ya configurada)" : ""}
                  </label>
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder={
                      setupStatus?.geminiConfigured
                        ? "Ya guardada (pega otra solo si quieres cambiarla)"
                        : "Pega tu clave de Google AI Studio..."
                    }
                    className="w-full rounded-xl border border-[#18141F]/15 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#18141F]">
                    MONID_API_KEY (opcional — TikTok/YouTube gratis)
                  </label>
                  <input
                    type="password"
                    value={monidKey}
                    onChange={(e) => setMonidKey(e.target.value)}
                    placeholder="Opcional: clave de monid.ai"
                    className="w-full rounded-xl border border-[#18141F]/15 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  disabled={busy || (!geminiKey.trim() && !monidKey.trim())}
                  onClick={handleSaveKeys}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FF3B6B] px-5 py-2.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-40"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Probar y guardar API
                </button>
                <button
                  onClick={() => setStep(2)}
                  className="ml-auto inline-flex items-center gap-2 rounded-xl bg-[#18141F] px-5 py-2.5 text-sm font-bold text-white hover:opacity-90"
                >
                  Continuar a fuentes de marca →
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* STEP 2 */}
        {step === 2 ? (
          <div className="space-y-5 rounded-3xl border-2 border-[#18141F]/10 bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-xl font-bold">¿Qué fuentes quieres usar para conocer tu marca?</h2>
              <p className="text-sm text-[#6B6178]">
                Elige una, varias o todas. Escaneamos tu información primero para no hacerte preguntas innecesarias.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">Nombre de tu marca / negocio</label>
                <input
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="Ej. Café Sierra, Estudio Fit, Tu Tienda..."
                  className="w-full rounded-xl border border-[#18141F]/15 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={() => setEnabledSources(["web", "local", "tiktok", "instagram"])}
                  className="rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--rf-ink)] hover:border-[var(--rf-ink)]"
                >
                  Seleccionar todas las fuentes
                </button>
              </div>
            </div>

            {/* Optional brand contact & social handles */}
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold">Instagram (opcional)</label>
                <input
                  value={instagramHandle}
                  onChange={(e) => setInstagramHandle(e.target.value)}
                  placeholder="@tu_marca"
                  className="w-full rounded-xl border border-[#18141F]/15 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">TikTok (opcional)</label>
                <input
                  value={tiktokHandle}
                  onChange={(e) => setTiktokHandle(e.target.value)}
                  placeholder="@tu_marca"
                  className="w-full rounded-xl border border-[#18141F]/15 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">WhatsApp comercial (opcional)</label>
                <input
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+57 300 000 0000"
                  className="w-full rounded-xl border border-[#18141F]/15 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            {/* Source toggles */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                { key: "web" as const, label: "Página Web / Tienda", icon: Globe },
                { key: "local" as const, label: "Recursos Locales", icon: FolderUp },
                { key: "tiktok" as const, label: "TikTok", icon: Music2 },
                { key: "instagram" as const, label: "Instagram", icon: Instagram },
              ].map(({ key, label, icon: Icon }) => {
                const active = enabledSources.includes(key);
                return (
                  <button
                    key={key}
                    onClick={() => toggleSource(key)}
                    className={`flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition ${
                      active
                        ? "border-[#FF3B6B] bg-[#FFF2F5] text-[#18141F]"
                        : "border-[#18141F]/10 bg-[#FAF7F2] text-[#6B6178]"
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${active ? "text-[#FF3B6B]" : ""}`} />
                    <span className="text-sm font-bold">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Web ingest */}
            {enabledSources.includes("web") ? (
              <div className="rounded-2xl border border-[#18141F]/10 bg-[#FAF7F2] p-4">
                <label className="mb-1.5 block text-xs font-bold">
                  Pega una URL de tu página web o producto (extrae textos, precios y fotos reales)
                </label>
                <div className="flex gap-2">
                  <input
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://tu-tienda.com"
                    className="flex-1 rounded-xl border border-[#18141F]/15 bg-white px-3.5 py-2 text-sm"
                  />
                  <button
                    disabled={busy || !websiteUrl.trim()}
                    onClick={handleScanWeb}
                    className="rounded-xl bg-[#18141F] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                  >
                    {busy ? "Escaneando..." : "Extraer web"}
                  </button>
                </div>
              </div>
            ) : null}

            {/* Local uploads */}
            {enabledSources.includes("local") ? (
              <div className="grid gap-3 rounded-2xl border border-[#18141F]/10 bg-[#FAF7F2] p-4 md:grid-cols-3">
                {(
                  [
                    { cat: "videos", label: "Videos grabados (.mp4/.mov)", accept: "video/*" },
                    { cat: "photos", label: "Fotos / Logo (.png/.jpg/.webp)", accept: "image/*" },
                    { cat: "music", label: "Música de fondo (.mp3/.wav)", accept: "audio/*" },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.cat}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#18141F]/20 bg-white p-4 text-center hover:border-[#FF3B6B]"
                  >
                    <FolderUp className="mb-1.5 h-5 w-5 text-[#FF3B6B]" />
                    <span className="text-xs font-bold">{item.label}</span>
                    <input
                      type="file"
                      multiple
                      accept={item.accept}
                      className="hidden"
                      onChange={(e) => handleUploadFiles(e.target.files, item.cat)}
                    />
                  </label>
                ))}
              </div>
            ) : null}

            {/* TikTok / Instagram */}
            {enabledSources.includes("tiktok") || enabledSources.includes("instagram") ? (
              <div className="rounded-2xl border border-[#18141F]/10 bg-[#FAF7F2] p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold">Referencia social:</span>
                  <button
                    onClick={() => setSocialPlatform("tiktok")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      socialPlatform === "tiktok" ? "bg-[#18141F] text-white" : "bg-white"
                    }`}
                  >
                    TikTok
                  </button>
                  <button
                    onClick={() => setSocialPlatform("instagram")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      socialPlatform === "instagram" ? "bg-[#18141F] text-white" : "bg-white"
                    }`}
                  >
                    Instagram
                  </button>
                </div>
                <input
                  value={socialUrl}
                  onChange={(e) => setSocialUrl(e.target.value)}
                  placeholder={`URL de ${socialPlatform} (perfil o video de referencia)`}
                  className="w-full rounded-xl border border-[#18141F]/15 bg-white px-3.5 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <input
                    value={socialNotes}
                    onChange={(e) => setSocialNotes(e.target.value)}
                    placeholder="Pega aquí el caption, hook o idea viral que te gustó..."
                    className="flex-1 rounded-xl border border-[#18141F]/15 bg-white px-3.5 py-2 text-sm"
                  />
                  <button
                    disabled={busy || (!socialUrl.trim() && !socialNotes.trim())}
                    onClick={handleAddSocial}
                    className="rounded-xl bg-[#18141F] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                  >
                    Agregar
                  </button>
                </div>
              </div>
            ) : null}

            {/* Extracted sources summary */}
            {ingestedSources.length > 0 ? (
              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#6B6178]">
                  Recursos listos ({ingestedSources.length})
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {ingestedSources.map((src) => (
                    <div
                      key={src.id}
                      className="flex items-center gap-3 rounded-xl border border-[#18141F]/10 bg-white p-2.5"
                    >
                      {src.images[0] ? (
                        <img
                          src={src.images[0]}
                          alt={src.title}
                          className="h-12 w-12 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#FAF7F2] text-xs font-bold uppercase">
                          {src.kind.replace("local_", "")}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{src.title}</div>
                        <div className="truncate text-xs text-[#6B6178]">
                          {src.priceLabel || src.description || src.kind}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setStep(1)}
                className="rounded-xl border border-[#18141F]/15 px-4 py-2.5 text-sm font-bold"
              >
                ← Atrás
              </button>
              <button
                disabled={busy}
                onClick={startInterview}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF3B6B] px-6 py-2.5 text-sm font-bold text-white hover:opacity-95"
              >
                <Wand2 className="h-4 w-4" />
                Iniciar entrevista IA sobre mi marca →
              </button>
            </div>
          </div>
        ) : null}

        {/* STEP 3 */}
        {step === 3 ? (
          <div className="space-y-4 rounded-3xl border-2 border-[#18141F]/10 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Entrevista rápida de Brand DNA</h2>
                <p className="text-xs text-[#6B6178]">
                  Responde 3 preguntas cortas para que cada Reel y Post salga con la voz real de tu marca.
                </p>
              </div>
              <button
                disabled={busy}
                onClick={() => finishAndCreateBrand()}
                className="rounded-xl border-2 border-[#18141F] bg-[#FFE600] px-4 py-2 text-xs font-extrabold text-[#18141F]"
              >
                Guardar marca y abrir estudio →
              </button>
            </div>

            <div className="max-h-80 space-y-3 overflow-y-auto rounded-2xl bg-[#FAF7F2] p-4">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "assistant"
                      ? "bg-white text-[#18141F] shadow-xs border border-[#18141F]/10"
                      : "ml-auto bg-[#18141F] text-white"
                  }`}
                >
                  {m.content}
                </div>
              ))}
              {busy ? (
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#6B6178]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Pensando siguiente pregunta...
                </div>
              ) : null}
            </div>

            {!readyToFinish ? (
              <div className="flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void sendInterviewReply();
                  }}
                  placeholder="Escribe tu respuesta aquí..."
                  className="flex-1 rounded-xl border border-[#18141F]/15 px-4 py-2.5 text-sm"
                />
                <button
                  disabled={busy || !chatInput.trim()}
                  onClick={sendInterviewReply}
                  className="rounded-xl bg-[#FF3B6B] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40"
                >
                  Enviar
                </button>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4">
                <div className="text-sm font-extrabold text-emerald-950">
                  ¡Brand DNA listo! Elige una idea para crear tu primer contenido al instante:
                </div>
                <div className="grid gap-2 md:grid-cols-3">
                  {initialIdeas.map((idea, idx) => (
                    <button
                      key={idx}
                      disabled={busy}
                      onClick={() => finishAndCreateBrand(idea)}
                      className="flex flex-col justify-between rounded-xl border border-emerald-300 bg-white p-3 text-left hover:border-[#FF3B6B]"
                    >
                      <span className="mb-1 inline-block w-fit rounded-md bg-[#FFE600] px-2 py-0.5 text-[10px] font-black uppercase">
                        {idea.format}
                      </span>
                      <div className="text-sm font-bold text-[#18141F]">{idea.title}</div>
                      <div className="mt-1 text-xs text-[#6B6178]">{idea.hook}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
