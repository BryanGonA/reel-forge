import type { ArtDirection, BackgroundTheme, BrandProfile } from "./types.ts";

const HEX_RE = /^#([0-9a-f]{6})$/i;

export function sanitizeHex(input: string | undefined, fallback: string): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (HEX_RE.test(trimmed)) return trimmed.toUpperCase();
  if (/^#([0-9a-f]{3})$/i.test(trimmed)) {
    const [, r, g, b] = trimmed.toUpperCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = sanitizeHex(hex, "#16131D").slice(1);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function isDarkHex(hex: string): boolean {
  return relativeLuminance(hex) < 0.34;
}

export function pickReadableInk(bgHex: string, preferred?: string): string {
  const cleanBg = sanitizeHex(bgHex, "#F8F5EF");
  if (preferred) {
    const cleanPref = sanitizeHex(preferred, "");
    if (cleanPref && contrastRatio(cleanBg, cleanPref) >= 4.5) {
      return cleanPref;
    }
  }
  return isDarkHex(cleanBg) ? "#FAF8F5" : "#15121B";
}

export function pickReadableMutedInk(bgHex: string, preferred?: string): string {
  const cleanBg = sanitizeHex(bgHex, "#F8F5EF");
  if (preferred) {
    const cleanPref = sanitizeHex(preferred, "");
    if (cleanPref && contrastRatio(cleanBg, cleanPref) >= 4.5) {
      return cleanPref;
    }
  }
  return isDarkHex(cleanBg) ? "#D7D0E0" : "#4E465C";
}

export function mapSurfaceToLegacyTheme(surface: ArtDirection["surfaceStyle"]): BackgroundTheme {
  switch (surface) {
    case "real-video":
      return "real-video";
    case "kinetic-editorial":
    case "luxury-dark":
      return "color-blocks";
    case "radiant-mesh":
    case "soft-split":
      return "sunlit-mesh";
    case "atelier-canvas":
    default:
      return "studio-paper";
  }
}

export function deriveBrandArtDirection(
  brand: Pick<
    BrandProfile,
    "name" | "niche" | "tone" | "accentColor" | "highlightColor" | "sources"
  >,
  allowRealVideo = true,
  instruction?: string,
  previousSurface?: ArtDirection["surfaceStyle"],
): ArtDirection {
  const accent = sanitizeHex(brand.accentColor, "#E63956");
  const highlight = sanitizeHex(brand.highlightColor, "#F5C451");
  const cleanInst = (instruction ?? "").toLowerCase();
  const combined = `${cleanInst} ${brand.name} ${brand.niche} ${brand.tone}`.toLowerCase();
  const hasVideo = allowRealVideo && brand.sources.some((s) => s.kind === "local_video");

  if (hasVideo && (!cleanInst || /(video|clip|real|fondo real)/.test(cleanInst))) {
    return ensureReadableArtDirection({
      styleName: "Escena Real de Marca",
      rationale: "Usa tu clip local en primer plano con contraste cinematográfico y tipografía nítida.",
      surfaceStyle: "real-video",
      canvasBg: "#14111B",
      secondaryBg: "#211B2D",
      inkColor: "#FAF8F5",
      mutedInkColor: "#E5DFEC",
      accentColor: accent,
      highlightColor: highlight,
      cardBg: "#FFFFFF",
      fontMood: "modern",
      cornerRadius: 28,
      frameStyle: "floating-glass",
    });
  }

  const presets: ArtDirection[] = [
    ensureReadableArtDirection({
      styleName: "Estudio Táctil Creativo",
      rationale: "Superficie cálida de taller con acentos vibrantes que hacen resaltar tus productos.",
      surfaceStyle: "atelier-canvas",
      canvasBg: "#FCF8F2",
      secondaryBg: "#F7EAE0",
      inkColor: "#171320",
      mutedInkColor: "#524860",
      accentColor: accent,
      highlightColor: highlight,
      cardBg: "#FFFFFF",
      fontMood: "playful",
      cornerRadius: 32,
      frameStyle: "editorial-border",
    }),
    ensureReadableArtDirection({
      styleName: "Editorial Nocturno",
      rationale: "Contraste profundo con tipografía editorial serif y luz cálida para máxima sofisticación.",
      surfaceStyle: "luxury-dark",
      canvasBg: "#16131A",
      secondaryBg: "#261F2D",
      inkColor: "#FAF6F0",
      mutedInkColor: "#D6CEE0",
      accentColor: accent,
      highlightColor: highlight,
      cardBg: "#221D28",
      fontMood: "editorial",
      cornerRadius: 20,
      frameStyle: "hairline",
    }),
    ensureReadableArtDirection({
      styleName: "Cinético de Alto Impacto",
      rationale: "Bloques editoriales de ritmo rápido y tipografía contundente orientada a retención.",
      surfaceStyle: "kinetic-editorial",
      canvasBg: "#F6F5F0",
      secondaryBg: "#14131A",
      inkColor: "#14131A",
      mutedInkColor: "#4D4959",
      accentColor: accent,
      highlightColor: highlight,
      cardBg: "#FFFFFF",
      fontMood: "bold",
      cornerRadius: 24,
      frameStyle: "clean-shadow",
    }),
    ensureReadableArtDirection({
      styleName: "Atmósfera Luminosa",
      rationale: "Gradiente envolvente luminoso y composición aireada que transmite frescura y cercanía.",
      surfaceStyle: "radiant-mesh",
      canvasBg: "#FAF6F3",
      secondaryBg: "#F5E4EC",
      inkColor: "#1B1722",
      mutedInkColor: "#574D64",
      accentColor: accent,
      highlightColor: highlight,
      cardBg: "#FFFFFF",
      fontMood: "editorial",
      cornerRadius: 32,
      frameStyle: "clean-shadow",
    }),
    ensureReadableArtDirection({
      styleName: "Corte Geométrico Moderno",
      rationale: "Composición asimétrica en dos tonos con equilibrio limpio y foco total en el mensaje.",
      surfaceStyle: "soft-split",
      canvasBg: "#F9F6F1",
      secondaryBg: "#EFE7DD",
      inkColor: "#16131D",
      mutedInkColor: "#524A5E",
      accentColor: accent,
      highlightColor: highlight,
      cardBg: "#FFFFFF",
      fontMood: "modern",
      cornerRadius: 26,
      frameStyle: "clean-shadow",
    }),
  ];

  // Honor explicit user instruction keywords first
  if (cleanInst) {
    if (/(noche|nocturn|oscur|lujo|noir|elegante|premium|cafe|café)/.test(cleanInst)) {
      return presets[1]!;
    }
    if (/(cinétic|cinetic|pop|impacto|energ|fuerte|bloques|audaz)/.test(cleanInst)) {
      return presets[2]!;
    }
    if (/(luz|luminos|malla|pastel|suave|botán|botan|fresc|coral|rosa)/.test(cleanInst)) {
      return presets[3]!;
    }
    if (/(minimal|limpi|modern|geometr|split|dos tonos)/.test(cleanInst)) {
      return presets[4]!;
    }
    if (/(taller|artesanal|papel|creativ|calid|cálid)/.test(cleanInst)) {
      return presets[0]!;
    }
  }

  // If redesigning without an explicit keyword, cycle to a genuinely different surfaceStyle
  if (previousSurface) {
    const idx = presets.findIndex((p) => p.surfaceStyle === previousSurface);
    return presets[(idx + 1) % presets.length]!;
  }

  if (/(lujo|joya|cafe|café|gourmet|arquitect|moda|perfum|vino|editorial|hotel|spa)/.test(combined)) {
    return presets[1]!;
  }
  if (/(sticker|papel|creativ|regalo|dulce|infantil|craft|arte|ilustr|diseñ|empaque)/.test(combined)) {
    return presets[0]!;
  }
  if (/(fit|deport|tech|saas|software|gym|agencia|marketing|crypto|ia|ai)/.test(combined)) {
    return presets[2]!;
  }
  if (/(salud|belleza|skin|cosmet|organi|botani|natural|bienestar|yoga)/.test(combined)) {
    return presets[3]!;
  }

  return presets[4]!;
}

export function ensureReadableArtDirection(
  raw: Partial<ArtDirection> | undefined,
  fallback?: ArtDirection,
): ArtDirection {
  const base: ArtDirection = fallback ?? {
    styleName: "Composición Editorial",
    rationale: "Dirección visual diseñada automáticamente para máxima legibilidad y coherencia de marca.",
    surfaceStyle: "atelier-canvas",
    canvasBg: "#F8F5EF",
    secondaryBg: "#EFE8DC",
    inkColor: "#15121B",
    mutedInkColor: "#4E465C",
    accentColor: "#E63956",
    highlightColor: "#F5C451",
    cardBg: "#FFFFFF",
    fontMood: "modern",
    cornerRadius: 28,
    frameStyle: "clean-shadow",
  };

  const surfaceStyle = raw?.surfaceStyle ?? base.surfaceStyle;
  let canvasBg = sanitizeHex(raw?.canvasBg, base.canvasBg);
  let secondaryBg = sanitizeHex(raw?.secondaryBg, base.secondaryBg);

  if (surfaceStyle === "luxury-dark" && !isDarkHex(canvasBg)) {
    canvasBg = "#16131A";
    secondaryBg = "#241E2B";
  }

  const accentColor = sanitizeHex(raw?.accentColor, base.accentColor);
  const highlightColor = sanitizeHex(raw?.highlightColor, base.highlightColor);
  const inkColor = pickReadableInk(canvasBg, raw?.inkColor);
  const mutedInkColor = pickReadableMutedInk(canvasBg, raw?.mutedInkColor);
  const cardBg = sanitizeHex(raw?.cardBg, isDarkHex(canvasBg) ? "#231E2A" : "#FFFFFF");

  const radius =
    typeof raw?.cornerRadius === "number" && Number.isFinite(raw.cornerRadius)
      ? Math.min(44, Math.max(10, Math.round(raw.cornerRadius)))
      : base.cornerRadius;

  return {
    styleName: raw?.styleName?.trim().slice(0, 60) || base.styleName,
    rationale: raw?.rationale?.trim().slice(0, 200) || base.rationale,
    surfaceStyle,
    canvasBg,
    secondaryBg,
    inkColor,
    mutedInkColor,
    accentColor,
    highlightColor,
    cardBg,
    fontMood: raw?.fontMood ?? base.fontMood,
    cornerRadius: radius,
    frameStyle: raw?.frameStyle ?? base.frameStyle,
  };
}
