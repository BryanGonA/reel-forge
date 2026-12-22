import React from "react";
import { Composition, Still, type CalculateMetadataFunction } from "remotion";
import {
  PostStillPropsSchema,
  ReelRenderPropsSchema,
  type PostStillProps,
  type ReelRenderProps,
} from "../shared/types.ts";
import { SocialPostStill } from "./SocialPostStill.tsx";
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
  </>
);
