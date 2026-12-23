import React from "react";
import { Composition, Still, type CalculateMetadataFunction } from "remotion";
import {
  PostStillPropsSchema,
  ReelRenderPropsSchema,
  Scene3DPropsSchema,
  StoryFilmRenderPropsSchema,
  StoryStillPropsSchema,
  type PostStillProps,
  type ReelRenderProps,
  type Scene3DProps,
  type StoryFilmRenderProps,
  type StoryStillProps,
} from "../shared/types.ts";
import { Scene3DVideo } from "./Scene3DVideo.tsx";
import { SocialPostStill } from "./SocialPostStill.tsx";
import { StoryArcStill } from "./StoryArcStill.tsx";
import { StoryFilmVideo } from "./StoryFilmVideo.tsx";
import { ViralRetentionReel } from "./ViralRetentionReel.tsx";

const DEFAULT_REEL_PROPS: ReelRenderProps = {
  id: "demo-reel",
  title: "¿Por qué tu competencia vende más caro?",
  brandName: "Demo Studio",
  fps: 30,
  durationSeconds: 14,
  backgroundTheme: "studio-paper",
  accentColor: "#FF3B6B",
  highlightColor: "#FFE600",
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
      atSeconds: 2.4,
      layout: "versus",
      eyebrow: "EL 90% IGNORA ESTO",
      badTitle: "Presentación genérica",
      badSub: "Te comparan solo por precio",
      goodTitle: "Identidad propia",
      goodSub: "Se ve premium y sube tu margen",
    },
    {
      atSeconds: 10.5,
      layout: "loop_cta",
      badge: "MÁNDASELO A UN EMPRENDEDOR",
      headline: "QUE AÚN SE PREGUNTA…",
      handle: "@tu_marca",
      storeUrl: "tu-tienda.example.com",
    },
  ],
};

const DEFAULT_POST_PROPS: PostStillProps = {
  id: "demo-post",
  brandName: "Demo Studio",
  handle: "@tu_marca",
  storeUrl: "tu-tienda.example.com",
  format: "4:5",
  backgroundTheme: "studio-paper",
  accentColor: "#FF3B6B",
  highlightColor: "#FFE600",
  slideIndex: 0,
  totalSlides: 4,
  slide: {
    id: "slide-1",
    role: "cover",
    eyebrow: "SECRETO DE MARCA",
    headline: "Por qué la presentación duplica el valor percibido",
    body: "Desliza y descubre cómo una identidad clara transforma cada pedido.",
  },
};

const DEFAULT_STORY_PROPS: StoryStillProps = {
  id: "demo-story",
  brandName: "Demo Studio",
  handle: "@tu_marca",
  storeUrl: "tu-tienda.example.com",
  accentColor: "#E63956",
  highlightColor: "#F5C451",
  frameIndex: 0,
  totalFrames: 4,
  frame: {
    id: "frame-1",
    kind: "hook-poll",
    stepLabel: "1 · ENGANCHE",
    headline: "¿Tus clientes presumen tus pedidos en historias?",
    body: "Vota rápido y descubre el cambio de presentación más simple:",
    pollOptionA: "Todavía no",
    pollOptionB: "Quiero lograrlo ya",
  },
};

const DEFAULT_SCENE3D_PROPS: Scene3DProps = {
  id: "demo-3d",
  brandName: "Demo Studio",
  handle: "@tu_marca",
  fps: 30,
  durationSeconds: 8,
  preset: "bottle-label",
  headline: "Tu empaque en 3D real",
  sublabel: "Generado con Three.js y Sculta sin instalar Blender",
  cameraMotion: "orbit-360",
  lightingMood: "studio-soft",
};

const calculateReelMetadata: CalculateMetadataFunction<ReelRenderProps> = async ({
  props,
}) => {
  const fps = props.fps ?? 30;
  return {
    fps,
    width: 1080,
    height: 1920,
    durationInFrames: Math.max(fps * 6, Math.round(props.durationSeconds * fps)),
    defaultOutName: `${props.id}.mp4`,
  };
};

const calculatePostMetadata: CalculateMetadataFunction<PostStillProps> = async ({
  props,
}) => ({
  width: 1080,
  height: props.format === "1:1" ? 1080 : 1350,
  defaultOutName: `${props.id}-slide-${props.slideIndex + 1}.png`,
});

const calculateScene3DMetadata: CalculateMetadataFunction<Scene3DProps> = async ({
  props,
}) => {
  const fps = props.fps ?? 30;
  return {
    fps,
    width: 1080,
    height: 1920,
    durationInFrames: Math.max(fps * 4, Math.round(props.durationSeconds * fps)),
    defaultOutName: `${props.id}.mp4`,
  };
};

const DEFAULT_STORY_FILM_PROPS: StoryFilmRenderProps = {
  id: "demo-story-film",
  brandName: "Demo Studio",
  handle: "@tu_marca",
  aspectRatio: "9:16",
  fps: 30,
  durationSeconds: 16,
  avatarName: "Sofi 3D",
  captions: [],
  shots: [
    {
      id: "shot-1",
      title: "Gancho narrativo",
      engine: "avatar-3d",
      durationSeconds: 4.5,
      eyebrow: "HISTORIA REAL",
      onScreenHeadline: "Casi pierdo mi mejor cliente por este detalle",
      dialogue: "Casi pierdo mi mejor cliente por entregar un pedido sin identidad.",
      emotion: "surprised",
      cameraMove: "dolly-in",
      prop3d: "gift-box",
      scultaPipeCode: "",
      aiVideoPrompt: "",
      aiVideoQuality: "720p",
      aiVideoMuted: true,
    },
    {
      id: "shot-2",
      title: "Revelación 3D",
      engine: "product-3d",
      durationSeconds: 4,
      eyebrow: "EL CAMBIO EN 3D",
      onScreenHeadline: "Un empaque pensado para presumir",
      dialogue: "Bastó un solo detalle personalizado para cambiar por completo la experiencia.",
      emotion: "excited",
      cameraMove: "orbit",
      prop3d: "bottle",
      scultaPipeCode: "",
      aiVideoPrompt: "",
      aiVideoQuality: "720p",
      aiVideoMuted: true,
    },
    {
      id: "shot-3",
      title: "Cierre con personaje",
      engine: "avatar-3d",
      durationSeconds: 4,
      eyebrow: "RESULTADO",
      onScreenHeadline: "Hoy mis clientes suben cada pedido a redes",
      dialogue: "Guarda esta historia si quieres que tu marca también sea inolvidable.",
      emotion: "happy",
      cameraMove: "close-up",
      prop3d: "floating-card",
      scultaPipeCode: "",
      aiVideoPrompt: "",
      aiVideoQuality: "720p",
      aiVideoMuted: true,
    },
  ],
};

const calculateStoryFilmMetadata: CalculateMetadataFunction<StoryFilmRenderProps> = async ({
  props,
}) => {
  const fps = props.fps ?? 30;
  const totalSec = props.shots.reduce((sum, s) => sum + s.durationSeconds, 0);
  const isWide = props.aspectRatio === "16:9";
  return {
    fps,
    width: isWide ? 1920 : 1080,
    height: isWide ? 1080 : 1920,
    durationInFrames: Math.max(fps * 6, Math.round(Math.max(totalSec, props.durationSeconds) * fps)),
    defaultOutName: `${props.id}.mp4`,
  };
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="ViralRetentionReel"
      component={ViralRetentionReel}
      schema={ReelRenderPropsSchema}
      durationInFrames={Math.round(DEFAULT_REEL_PROPS.durationSeconds * 30)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_REEL_PROPS}
      calculateMetadata={calculateReelMetadata}
    />
    <Still
      id="SocialPostStill"
      component={SocialPostStill}
      schema={PostStillPropsSchema}
      width={1080}
      height={1350}
      defaultProps={DEFAULT_POST_PROPS}
      calculateMetadata={calculatePostMetadata}
    />
    <Still
      id="StoryArcStill"
      component={StoryArcStill}
      schema={StoryStillPropsSchema}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_STORY_PROPS}
    />
    <Composition
      id="Scene3DVideo"
      component={Scene3DVideo}
      schema={Scene3DPropsSchema}
      durationInFrames={Math.round(DEFAULT_SCENE3D_PROPS.durationSeconds * 30)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_SCENE3D_PROPS}
      calculateMetadata={calculateScene3DMetadata}
    />
    <Composition
      id="StoryFilmVideo"
      component={StoryFilmVideo}
      schema={StoryFilmRenderPropsSchema}
      durationInFrames={Math.round(DEFAULT_STORY_FILM_PROPS.durationSeconds * 30)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_STORY_FILM_PROPS}
      calculateMetadata={calculateStoryFilmMetadata}
    />
  </>
);
