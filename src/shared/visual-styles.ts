import type { VisualStylePreset } from "./types.ts";

export interface VisualStyleMeta {
  id: VisualStylePreset;
  label: string;
  badge: string;
  description: string;
  promptDirective: string;
  defaultTransparent?: boolean;
}

export const VISUAL_STYLE_PRESETS: Record<VisualStylePreset, VisualStyleMeta> = {
  "product-3d-octane": {
    id: "product-3d-octane",
    label: "Producto 3D · Octane Studio",
    badge: "3D Fotorealista",
    description: "Render comercial estilo Cinema4D/Octane con luces de estudio, materiales táctiles y sombras limpias.",
    promptDirective:
      "Commercial 3D product render in Cinema4D and Octane Render style, tactile luxury packaging materials, subtle rim lighting, soft studio shadows, ultra crisp 8K detail, clean composition, no text or watermarks.",
  },
  "pixar-toy-3d": {
    id: "pixar-toy-3d",
    label: "Personaje 3D · Cine Animado",
    badge: "3D Estilizado",
    description: "Personajes, mascotas o escenas 3D expresivas estilo cine animado de alto presupuesto.",
    promptDirective:
      "High-budget 3D animated film still, stylized expressive character and tactile set design, soft subsurface scattering, warm volumetric studio lighting, cinematic shallow depth of field, clean render, no text.",
  },
  "editorial-lifestyle": {
    id: "editorial-lifestyle",
    label: "Fotografía Editorial / Lifestyle",
    badge: "2D Comercial",
    description: "Foto de campaña publicitaria con luz natural cálida, desenfoque real y estética de revista.",
    promptDirective:
      "Commercial lifestyle campaign photography, warm golden hour sunlight, shallow depth of field 50mm f/1.8, authentic tactile textures, magazine editorial art direction, no text or logos unless in reference.",
  },
  "studio-minimal": {
    id: "studio-minimal",
    label: "Estudio Minimalista · Pedestal",
    badge: "2D / 3D Limpio",
    description: "Escenario arquitectónico en alabastro/piedra con luz softbox perfecta para e-commerce premium.",
    promptDirective:
      "Minimalist luxury studio photography on sculpted stone and warm alabaster surfaces, crisp architectural shadows, softbox diffusion lighting, museum-grade product showcase, clean negative space, no text.",
  },
  "cinema-neon": {
    id: "cinema-neon",
    label: "Cine Nocturno · Dramático",
    badge: "Cine",
    description: "Iluminación anamórfica con alto contraste, reflejos sutiles y presencia cinematográfica.",
    promptDirective:
      "Anamorphic cinematic still, moody dark studio lighting with subtle accent rim glow, rich reflections, 35mm film color grading, dramatic contrast, ultra detailed, no text or watermarks.",
  },
  "sticker-cutout": {
    id: "sticker-cutout",
    label: "Sticker / Objeto 3D PNG Transparente",
    badge: "Fondo Alpha",
    description: "Genera stickers 3D o elementos gráficos con fondo 100% transparente listos para montar en Reels y Posts.",
    promptDirective:
      "Isolated glossy die-cut 3D vinyl sticker / graphic icon centered cleanly with crisp edges, tactile glossy finish, subtle studio highlights, completely isolated subject on transparent background, no drop shadow, no text unless requested.",
    defaultTransparent: true,
  },
};

export const VISUAL_STYLE_LIST: VisualStyleMeta[] = Object.values(VISUAL_STYLE_PRESETS);

export const CINEMA_CAMERA_PRESETS = [
  {
    id: "macro-dolly",
    label: "Acercamiento Macro (Dolly-In)",
    promptHint: "Smooth slow cinematic dolly-in camera movement focusing on fine tactile details",
  },
  {
    id: "orbit-hero",
    label: "Órbita 360° de Producto",
    promptHint: "Smooth 180-degree orbital studio camera move circling the hero product",
  },
  {
    id: "unboxing-hands",
    label: "Unboxing en Primera Persona",
    promptHint: "Natural close-up hands revealing and opening the package with crisp smooth motion",
  },
  {
    id: "handheld-ugc",
    label: "Cámara Dinámica UGC / Reels",
    promptHint: "Energetic subtle handheld camera motion with authentic natural lighting for viral social reels",
  },
  {
    id: "dramatic-reveal",
    label: "Revelación Cinematográfica",
    promptHint: "Dramatic slow tilt-up reveal with shifting warm rim light and shallow depth of field",
  },
] as const;
