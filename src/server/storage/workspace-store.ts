import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  BrandAvatarSchema,
  BrandProfileSchema,
  PostProjectSchema,
  ReelProjectSchema,
  StoryFilmProjectSchema,
  StoryProjectSchema,
  VisualAssetSchema,
  type BrandAvatar,
  type BrandProfile,
  type PostProject,
  type ReelProject,
  type StoryFilmProject,
  type StoryProject,
  type VisualAsset,
} from "../../shared/types.ts";

export function slugifyName(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "brand"
  );
}

export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "-");
  const clean = base.replace(/^\.+/, "").slice(0, 120);
  return clean || `asset-${Date.now()}`;
}

export class WorkspaceStore {
  readonly workspaceDir: string;
  private readonly brandsDir: string;
  private readonly reelsDir: string;
  private readonly postsDir: string;
  private readonly storiesDir: string;
  private readonly storyFilmsDir: string;
  private readonly visualsDir: string;
  private readonly avatarsDir: string;
  readonly uploadsDir: string;
  readonly audioDir: string;
  readonly rendersDir: string;

  constructor(workspaceDir: string) {
    this.workspaceDir = path.resolve(workspaceDir);
    this.brandsDir = path.join(this.workspaceDir, "brands");
    this.reelsDir = path.join(this.workspaceDir, "reels");
    this.postsDir = path.join(this.workspaceDir, "posts");
    this.storiesDir = path.join(this.workspaceDir, "stories");
    this.storyFilmsDir = path.join(this.workspaceDir, "storyfilms");
    this.visualsDir = path.join(this.workspaceDir, "visuals");
    this.avatarsDir = path.join(this.workspaceDir, "avatars");
    this.uploadsDir = path.join(this.workspaceDir, "uploads");
    this.audioDir = path.join(this.workspaceDir, "audio");
    this.rendersDir = path.join(this.workspaceDir, "renders");

    for (const dir of [
      this.workspaceDir,
      this.brandsDir,
      this.reelsDir,
      this.postsDir,
      this.storiesDir,
      this.storyFilmsDir,
      this.visualsDir,
      this.avatarsDir,
      this.uploadsDir,
      this.audioDir,
      this.rendersDir,
    ]) {
      mkdirSync(dir, { recursive: true });
    }
  }

  resolveSafeFilePath(relativePath: string): string {
    const cleanRel = relativePath.replace(/^\/+/, "");
    if (!cleanRel || cleanRel.includes("\0")) {
      throw new Error("Invalid workspace file path.");
    }
    const resolved = path.resolve(this.workspaceDir, cleanRel);
    const rootWithSep = this.workspaceDir.endsWith(path.sep)
      ? this.workspaceDir
      : `${this.workspaceDir}${path.sep}`;
    if (!resolved.startsWith(rootWithSep)) {
      throw new Error("Path traversal blocked.");
    }
    return resolved;
  }

  resolveSafePublicFilePath(relativePath: string): string {
    const lexical = this.resolveSafeFilePath(relativePath);
    const allowedBases = [this.uploadsDir, this.audioDir, this.rendersDir].map((dir) => {
      const real = realpathSync(dir);
      return real.endsWith(path.sep) ? real : `${real}${path.sep}`;
    });

    if (!existsSync(lexical)) {
      const lexicalBases = [this.uploadsDir, this.audioDir, this.rendersDir].map((dir) =>
        dir.endsWith(path.sep) ? dir : `${dir}${path.sep}`,
      );
      if (!lexicalBases.some((base) => lexical.startsWith(base))) {
        throw new Error("Access to this workspace directory is forbidden.");
      }
      return lexical;
    }

    const canonical = realpathSync(lexical);
    if (!allowedBases.some((base) => canonical.startsWith(base))) {
      throw new Error("Symlink or path escape blocked.");
    }
    return canonical;
  }

  private writeJsonAtomic(filePath: string, data: unknown): void {
    const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
    renameSync(tmpPath, filePath);
  }

  private assertId(id: string): string {
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
      throw new Error("Invalid entity identifier.");
    }
    return id;
  }

  listBrands(): BrandProfile[] {
    const files = readdirSync(this.brandsDir).filter((f) => f.endsWith(".json"));
    const items: BrandProfile[] = [];
    for (const file of files) {
      try {
        const parsed = BrandProfileSchema.parse(
          JSON.parse(readFileSync(path.join(this.brandsDir, file), "utf8")),
        );
        items.push(parsed);
      } catch {
        // Ignore corrupted JSON files rather than crashing the dashboard
      }
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getBrand(id: string): BrandProfile | null {
    const safeId = this.assertId(id);
    const filePath = path.join(this.brandsDir, `${safeId}.json`);
    if (!existsSync(filePath)) return null;
    return BrandProfileSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));
  }

  saveBrand(brand: BrandProfile): BrandProfile {
    const parsed = BrandProfileSchema.parse({
      ...brand,
      updatedAt: new Date().toISOString(),
    });
    const safeId = this.assertId(parsed.id);
    this.writeJsonAtomic(path.join(this.brandsDir, `${safeId}.json`), parsed);
    return parsed;
  }

  deleteBrand(id: string): void {
    const safeId = this.assertId(id);
    const filePath = path.join(this.brandsDir, `${safeId}.json`);
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }
  }

  listReels(brandId?: string): ReelProject[] {
    const files = readdirSync(this.reelsDir).filter((f) => f.endsWith(".json"));
    const items: ReelProject[] = [];
    for (const file of files) {
      try {
        const parsed = ReelProjectSchema.parse(
          JSON.parse(readFileSync(path.join(this.reelsDir, file), "utf8")),
        );
        if (!brandId || parsed.brandId === brandId) {
          items.push(parsed);
        }
      } catch {
        // Skip invalid files
      }
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getReel(id: string): ReelProject | null {
    const safeId = this.assertId(id);
    const filePath = path.join(this.reelsDir, `${safeId}.json`);
    if (!existsSync(filePath)) return null;
    return ReelProjectSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));
  }

  saveReel(reel: ReelProject): ReelProject {
    const parsed = ReelProjectSchema.parse({
      ...reel,
      updatedAt: new Date().toISOString(),
    });
    const safeId = this.assertId(parsed.id);
    this.writeJsonAtomic(path.join(this.reelsDir, `${safeId}.json`), parsed);
    return parsed;
  }

  listPosts(brandId?: string): PostProject[] {
    const files = readdirSync(this.postsDir).filter((f) => f.endsWith(".json"));
    const items: PostProject[] = [];
    for (const file of files) {
      try {
        const parsed = PostProjectSchema.parse(
          JSON.parse(readFileSync(path.join(this.postsDir, file), "utf8")),
        );
        if (!brandId || parsed.brandId === brandId) {
          items.push(parsed);
        }
      } catch {
        // Skip invalid files
      }
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getPost(id: string): PostProject | null {
    const safeId = this.assertId(id);
    const filePath = path.join(this.postsDir, `${safeId}.json`);
    if (!existsSync(filePath)) return null;
    return PostProjectSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));
  }

  savePost(post: PostProject): PostProject {
    const parsed = PostProjectSchema.parse({
      ...post,
      updatedAt: new Date().toISOString(),
    });
    const safeId = this.assertId(parsed.id);
    this.writeJsonAtomic(path.join(this.postsDir, `${safeId}.json`), parsed);
    return parsed;
  }

  // --- Stories (9:16 Story Arcs) ---
  listStories(brandId?: string): StoryProject[] {
    const files = readdirSync(this.storiesDir).filter((f) => f.endsWith(".json"));
    const items: StoryProject[] = [];
    for (const file of files) {
      try {
        const parsed = StoryProjectSchema.parse(
          JSON.parse(readFileSync(path.join(this.storiesDir, file), "utf8")),
        );
        if (!brandId || parsed.brandId === brandId) items.push(parsed);
      } catch {
        // Skip invalid files
      }
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getStory(id: string): StoryProject | null {
    const safeId = this.assertId(id);
    const filePath = path.join(this.storiesDir, `${safeId}.json`);
    if (!existsSync(filePath)) return null;
    return StoryProjectSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));
  }

  saveStory(story: StoryProject): StoryProject {
    const parsed = StoryProjectSchema.parse({
      ...story,
      updatedAt: new Date().toISOString(),
    });
    const safeId = this.assertId(parsed.id);
    this.writeJsonAtomic(path.join(this.storiesDir, `${safeId}.json`), parsed);
    return parsed;
  }

  // --- 3D Video-Stories (Storyboard + Shot Routing) ---
  listStoryFilms(brandId?: string): StoryFilmProject[] {
    const files = readdirSync(this.storyFilmsDir).filter((f) => f.endsWith(".json"));
    const items: StoryFilmProject[] = [];
    for (const file of files) {
      try {
        const parsed = StoryFilmProjectSchema.parse(
          JSON.parse(readFileSync(path.join(this.storyFilmsDir, file), "utf8")),
        );
        if (!brandId || parsed.brandId === brandId) items.push(parsed);
      } catch {
        // Skip invalid files
      }
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getStoryFilm(id: string): StoryFilmProject | null {
    const safeId = this.assertId(id);
    const filePath = path.join(this.storyFilmsDir, `${safeId}.json`);
    if (!existsSync(filePath)) return null;
    return StoryFilmProjectSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));
  }

  saveStoryFilm(film: StoryFilmProject): StoryFilmProject {
    const parsed = StoryFilmProjectSchema.parse({
      ...film,
      updatedAt: new Date().toISOString(),
    });
    const safeId = this.assertId(parsed.id);
    this.writeJsonAtomic(path.join(this.storyFilmsDir, `${safeId}.json`), parsed);
    return parsed;
  }

  // --- Higgsfield-Style AI Visual Studio Assets (2D/3D Renders & AI Video Clips) ---
  listVisualAssets(brandId?: string): VisualAsset[] {
    const files = readdirSync(this.visualsDir).filter((f) => f.endsWith(".json"));
    const items: VisualAsset[] = [];
    for (const file of files) {
      try {
        const parsed = VisualAssetSchema.parse(
          JSON.parse(readFileSync(path.join(this.visualsDir, file), "utf8")),
        );
        if (!brandId || parsed.brandId === brandId) items.push(parsed);
      } catch {
        // Skip invalid files
      }
    }
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getVisualAsset(id: string): VisualAsset | null {
    const safeId = this.assertId(id);
    const filePath = path.join(this.visualsDir, `${safeId}.json`);
    if (!existsSync(filePath)) return null;
    return VisualAssetSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));
  }

  saveVisualAsset(asset: VisualAsset): VisualAsset {
    const parsed = VisualAssetSchema.parse(asset);
    const safeId = this.assertId(parsed.id);
    this.writeJsonAtomic(path.join(this.visualsDir, `${safeId}.json`), parsed);
    return parsed;
  }

  deleteVisualAsset(id: string): void {
    const safeId = this.assertId(id);
    const filePath = path.join(this.visualsDir, `${safeId}.json`);
    if (existsSync(filePath)) unlinkSync(filePath);
  }

  // --- Persistent Brand Avatars ---
  listAvatars(brandId?: string): BrandAvatar[] {
    const files = readdirSync(this.avatarsDir).filter((f) => f.endsWith(".json"));
    const items: BrandAvatar[] = [];
    for (const file of files) {
      try {
        const parsed = BrandAvatarSchema.parse(
          JSON.parse(readFileSync(path.join(this.avatarsDir, file), "utf8")),
        );
        if (!brandId || parsed.brandId === brandId) items.push(parsed);
      } catch {
        // Skip invalid files
      }
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getAvatar(id: string): BrandAvatar | null {
    const safeId = this.assertId(id);
    const filePath = path.join(this.avatarsDir, `${safeId}.json`);
    if (!existsSync(filePath)) return null;
    return BrandAvatarSchema.parse(JSON.parse(readFileSync(filePath, "utf8")));
  }

  saveAvatar(avatar: BrandAvatar): BrandAvatar {
    const parsed = BrandAvatarSchema.parse({
      ...avatar,
      updatedAt: new Date().toISOString(),
    });
    const safeId = this.assertId(parsed.id);
    this.writeJsonAtomic(path.join(this.avatarsDir, `${safeId}.json`), parsed);
    return parsed;
  }

  deleteAvatar(id: string): void {
    const safeId = this.assertId(id);
    const filePath = path.join(this.avatarsDir, `${safeId}.json`);
    if (existsSync(filePath)) unlinkSync(filePath);
  }

  saveUploadedAsset(params: {
    brandSlug: string;
    category: "videos" | "photos" | "music" | "models" | "avatars";
    originalName: string;
    bytes: Buffer;
  }): { relativePath: string; publicUrl: string } {
    const safeSlug = slugifyName(params.brandSlug);
    const safeName = `${Date.now()}-${sanitizeFilename(params.originalName)}`;
    const relativePath = path.posix.join("uploads", safeSlug, params.category, safeName);
    const fullPath = this.resolveSafeFilePath(relativePath);
    mkdirSync(path.dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, params.bytes);
    return {
      relativePath,
      publicUrl: `/workspace-files/${relativePath}`,
    };
  }

  seedDefaultExampleIfEmpty(): void {
    if (this.listBrands().length > 0) {
      return;
    }

    const now = new Date().toISOString();

    const brand = this.saveBrand({
      id: "brand-demo-studio",
      slug: "demo-studio",
      name: "Demo Studio",
      tagline: "Marca de ejemplo lista para personalizar en el asistente inicial",
      niche: "Productos personalizados, e-commerce y marcas creativas",
      audience: "Emprendedores y clientes que valoran el diseño y la experiencia de marca",
      tone: "Cercano, claro, dinámico y profesional",
      guardrails:
        "No inventar precios ni promociones. Usar únicamente los datos verificados de tus fuentes.",
      websiteUrl: "https://tu-tienda.example.com",
      instagramHandle: "@tu_marca",
      tiktokHandle: "@tu_marca",
      whatsappNumber: "",
      freeShippingNote: "Configura tu oferta o envío en el perfil de marca",
      accentColor: "#FF3B6B",
      highlightColor: "#FFE600",
      defaultBackground: "studio-paper",
      defaultVoiceProvider: "gemini",
      defaultVoiceName: "Zephyr",
      voiceLanguage: "es-CO",
      enabledSources: ["web", "local", "instagram", "tiktok"],
      onboarded: false,
      sources: [],
      createdAt: now,
      updatedAt: now,
    });

    this.saveReel({
      id: "reel-ejemplo-empaques",
      brandId: brand.id,
      title: "¿Por qué tu competencia vende lo mismo más caro?",
      script:
        "¿Por qué tu competencia vende lo mismo más caro? <short pause> " +
        "Fíjate en el detalle que el noventa por ciento ignora. <gasp> " +
        "La presentación. Cuando cuidas cada detalle de tu marca, dejas de competir por precio y tus clientes presumen tu producto en historias. " +
        "Guárdalo y mándaselo a ese amigo emprendedor que aún se pregunta...",
      voiceStyle:
        "Confident, charismatic Latin American creator speaking rapidly and expressively for a viral 14-second Instagram Reel.",
      voiceProvider: "gemini",
      voiceName: "Zephyr",
      seoCaption:
        "Cómo elevar el valor percibido de tu marca desde el primer vistazo.\n\n#branding #emprendedores #contenidoviral",
      productionNotes:
        "Una sola idea + loop infinito. Prueba primero como Trial Reel en Instagram con audio tendencia al 12%.",
      renderProps: {
        id: "reel-ejemplo-empaques",
        title: "¿Por qué tu competencia vende lo mismo más caro?",
        brandName: brand.name,
        fps: 30,
        durationSeconds: 14,
        backgroundTheme: "studio-paper",
        accentColor: brand.accentColor,
        highlightColor: brand.highlightColor,
        showSafeZone: false,
        captions: [],
        beats: [
          {
            atSeconds: 0,
            layout: "hook",
            eyebrow: "SECRETO DE MARCA",
            headline: "¿POR QUÉ TU COMPETENCIA VENDE MÁS CARO?",
          },
          {
            atSeconds: 2.5,
            layout: "versus",
            eyebrow: "EL 90% IGNORA ESTO",
            badTitle: "Presentación genérica",
            badSub: "Te comparan solo por precio",
            goodTitle: "Identidad propia",
            goodSub: "Se ve premium y sube tu margen",
          },
          {
            atSeconds: 6.2,
            layout: "hook",
            eyebrow: "EFECTO HISTORIAS",
            headline: "CUIDA EL PRIMER IMPACTO DE TU PRODUCTO",
          },
          {
            atSeconds: 10.6,
            layout: "loop_cta",
            badge: "MÁNDASELO A UN EMPRENDEDOR",
            headline: "QUE AÚN SE PREGUNTA…",
            handle: brand.instagramHandle,
            storeUrl: "tu-tienda.example.com",
          },
        ],
      },
      createdAt: now,
      updatedAt: now,
    });

    this.savePost({
      id: "post-ejemplo-carrusel",
      brandId: brand.id,
      sourceReelId: "reel-ejemplo-empaques",
      title: "Carrusel: Por qué la presentación sube tu margen",
      format: "4:5",
      backgroundTheme: "studio-paper",
      accentColor: brand.accentColor,
      highlightColor: brand.highlightColor,
      caption:
        "Cómo hacer que tu marca se vea premium desde el primer pedido.\n\nDesliza para ver el antes y después.\n\n#branding #emprendedores #marketingdigital",
      slides: [
        {
          id: "slide-1",
          role: "cover",
          eyebrow: "SECRETO DE MARCA",
          headline: "¿Por qué tu competencia vende más caro?",
          body: "Desliza y descubre el cambio de presentación que eleva el valor percibido al instante.",
        },
        {
          id: "slide-2",
          role: "versus",
          eyebrow: "EL 90% IGNORA ESTO",
          headline: "La diferencia está en el primer vistazo",
          body: "Cuando tu marca tiene identidad, dejas de competir por precio.",
          badTitle: "Sin identidad",
          badSub: "Nadie recuerda quién te compró",
          goodTitle: "Con marca propia",
          goodSub: "Se ve premium y tus clientes la comparten",
        },
        {
          id: "slide-3",
          role: "product",
          eyebrow: "PASO CLAVE",
          headline: "Agrega tus fotos y productos en el Wizard",
          body: "Conecta tu web o sube tus recursos locales para personalizar cada plantilla automáticamente.",
        },
        {
          id: "slide-4",
          role: "cta",
          eyebrow: "LISTO PARA CREAR",
          headline: "Personaliza este estudio con tu marca",
          body: "Guarda este carrusel y envíaselo a un amigo emprendedor.",
        },
      ],
      renderedPngs: [],
      createdAt: now,
      updatedAt: now,
    });
  }
}
