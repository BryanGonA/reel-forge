import React, { useEffect, useState } from "react";
import { ThreeCanvas } from "@remotion/three";
import { Audio, Video } from "@remotion/media";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type {
  Avatar3DConfig,
  StoryCameraMove,
  StoryFilmRenderProps,
  StoryFilmShot,
  StoryProp3D,
} from "../shared/types.ts";
import {
  DynamicBackground,
  getBeatPalette,
  getBodyFontFamily,
  getDisplayFontFamily,
  resolveEffectiveArtDirection,
  resolveMediaUrl,
} from "./backgrounds/DynamicBackground.tsx";
import { CaptionsOverlay } from "./CaptionsOverlay.tsx";
import { Avatar3DCharacter } from "./three/Avatar3DCharacter.tsx";

function useActiveShot(shots: StoryFilmShot[]) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  let cursor = 0;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i]!;
    const durFrames = Math.max(1, Math.round(s.durationSeconds * fps));
    if (frame < cursor + durFrames || i === shots.length - 1) {
      return {
        shot: s,
        index: i,
        localFrame: Math.max(0, frame - cursor),
        localDuration: durFrames,
      };
    }
    cursor += durFrames;
  }

  return { shot: shots[0]!, index: 0, localFrame: frame, localDuration: fps * 4 };
}

function useOptionalPropTexture(url?: string): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) {
      setTex(null);
      return;
    }
    let cancelled = false;
    const handle = delayRender(`story-prop-tex-${url.slice(0, 20)}`);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      url,
      (loaded) => {
        if (!cancelled) {
          loaded.colorSpace = THREE.SRGBColorSpace;
          setTex(loaded);
        }
        continueRender(handle);
      },
      undefined,
      () => {
        if (!cancelled) setTex(null);
        continueRender(handle);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);
  return tex;
}

function useOptionalPropGlb(url?: string): THREE.Group | null {
  const [group, setGroup] = useState<THREE.Group | null>(null);
  useEffect(() => {
    if (!url) {
      setGroup(null);
      return;
    }
    let cancelled = false;
    const handle = delayRender(`story-prop-glb-${url.slice(0, 20)}`);
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        if (!cancelled) {
          const root = gltf.scene.clone(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const scale = 1.6 / maxDim;
          root.scale.setScalar(scale);
          root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
          setGroup(root);
        }
        continueRender(handle);
      },
      undefined,
      () => {
        if (!cancelled) setGroup(null);
        continueRender(handle);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);
  return group;
}

const StoryPropMesh: React.FC<{
  prop3d: StoryProp3D;
  accentColor: string;
  highlightColor: string;
  textureUrl?: string;
  glbUrl?: string;
  position: [number, number, number];
  scale?: number;
  spinSpeed?: number;
  localFrame: number;
}> = ({
  prop3d,
  accentColor,
  highlightColor,
  textureUrl,
  glbUrl,
  position,
  scale = 1,
  spinSpeed = 0.02,
  localFrame,
}) => {
  const tex = useOptionalPropTexture(textureUrl);
  const glb = useOptionalPropGlb(prop3d === "sculta-glb" ? glbUrl : undefined);
  if (prop3d === "none") return null;

  const rotY = localFrame * spinSpeed;
  const bob = Math.sin(localFrame * 0.07) * 0.08;

  return (
    <group position={[position[0], position[1] + bob, position[2]]} rotation={[0.1, rotY, 0]} scale={[scale, scale, scale]}>
      {prop3d === "sculta-glb" && glb ? (
        <primitive object={glb} />
      ) : prop3d === "bottle" ? (
        <group>
          <mesh>
            <cylinderGeometry args={[0.42, 0.42, 1.28, 36]} />
            <meshPhysicalMaterial color="#F6F9FC" roughness={0.14} transparent opacity={0.94} />
          </mesh>
          <mesh position={[0, -0.04, 0]}>
            <cylinderGeometry args={[0.435, 0.435, 0.64, 36, 1, true]} />
            <meshStandardMaterial color={tex ? "#FFFFFF" : accentColor} map={tex ?? undefined} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.78, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.22, 24]} />
            <meshStandardMaterial color={accentColor} roughness={0.28} />
          </mesh>
        </group>
      ) : prop3d === "floating-card" ? (
        <mesh>
          <boxGeometry args={[1.05, 1.4, 0.1]} />
          <meshStandardMaterial color={tex ? "#FFFFFF" : accentColor} map={tex ?? undefined} roughness={0.25} />
        </mesh>
      ) : (
        /* gift-box default */
        <group>
          <mesh>
            <boxGeometry args={[1.05, 1.05, 1.05]} />
            <meshStandardMaterial color={tex ? "#FFFFFF" : accentColor} map={tex ?? undefined} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.58, 0]}>
            <boxGeometry args={[1.14, 0.16, 1.14]} />
            <meshStandardMaterial color={highlightColor} roughness={0.3} />
          </mesh>
        </group>
      )}
    </group>
  );
};

const Story3DSceneContent: React.FC<{
  shot: StoryFilmShot;
  avatarConfig: Avatar3DConfig;
  accentColor: string;
  highlightColor: string;
  localFrame: number;
  localDuration: number;
  isSpeaking: boolean;
  resolvedCustomAvatarGlb?: string;
  resolvedPropGlb?: string;
  resolvedPropTexture?: string;
}> = ({
  shot,
  avatarConfig,
  accentColor,
  highlightColor,
  localFrame,
  localDuration,
  isSpeaking,
  resolvedCustomAvatarGlb,
  resolvedPropGlb,
  resolvedPropTexture,
}) => {
  const progress = localFrame / Math.max(1, localDuration - 1);

  const stageRotationY = (move: StoryCameraMove): number => {
    switch (move) {
      case "orbit":
        return interpolate(progress, [0, 1], [-0.45, 0.45]);
      case "hero-sweep":
        return interpolate(progress, [0, 0.5, 1], [-0.35, 0.35, -0.15]);
      case "close-up":
        return interpolate(progress, [0, 1], [-0.08, 0.08]);
      default:
        return interpolate(progress, [0, 1], [-0.14, 0.14]);
    }
  };

  const stageScale =
    shot.cameraMove === "close-up"
      ? interpolate(progress, [0, 1], [1.14, 1.24])
      : shot.cameraMove === "dolly-in"
        ? interpolate(progress, [0, 1], [0.92, 1.06])
        : shot.cameraMove === "wide-stage"
          ? 0.84
          : 0.96;

  return (
    <>
      <ambientLight intensity={0.92} />
      <directionalLight position={[5, 8, 7]} intensity={1.65} color="#FFFBF4" />
      <pointLight position={[-5, 3, -3]} intensity={1.3} color={accentColor} />
      <pointLight position={[4, -2, 4]} intensity={0.75} color={highlightColor} />

      <group
        position={[0, -0.35, 0]}
        rotation={[0.06, stageRotationY(shot.cameraMove), 0]}
        scale={[stageScale, stageScale, stageScale]}
      >
        {/* Clean Studio Plinth Floor */}
        <mesh position={[0, -1.42, 0]}>
          <cylinderGeometry args={[1.92, 2.08, 0.22, 48]} />
          <meshStandardMaterial color="#1E1A28" roughness={0.42} metalness={0.18} />
        </mesh>
        <mesh position={[0, -1.29, 0]}>
          <cylinderGeometry args={[1.7, 1.7, 0.05, 48]} />
          <meshStandardMaterial color={accentColor} roughness={0.3} metalness={0.35} />
        </mesh>

        {shot.engine === "product-3d" ? (
          <StoryPropMesh
            prop3d={shot.prop3d === "none" ? "gift-box" : shot.prop3d}
            accentColor={accentColor}
            highlightColor={highlightColor}
            textureUrl={resolvedPropTexture}
            glbUrl={resolvedPropGlb}
            position={[0, 0.08, 0]}
            scale={1.42}
            spinSpeed={0.045}
            localFrame={localFrame}
          />
        ) : (
          <>
            <Avatar3DCharacter
              config={avatarConfig}
              emotion={shot.emotion}
              isSpeaking={isSpeaking}
              localFrame={localFrame}
              resolvedCustomGlbUrl={resolvedCustomAvatarGlb}
              position={[shot.prop3d !== "none" ? -0.46 : 0, -0.1, 0]}
            />
            {shot.prop3d !== "none" ? (
              <StoryPropMesh
                prop3d={shot.prop3d}
                accentColor={accentColor}
                highlightColor={highlightColor}
                textureUrl={resolvedPropTexture}
                glbUrl={resolvedPropGlb}
                position={[0.88, -0.42, 0.25]}
                scale={0.72}
                spinSpeed={0.025}
                localFrame={localFrame}
              />
            ) : null}
          </>
        )}
      </group>
    </>
  );
};

export const StoryFilmVideo: React.FC<StoryFilmRenderProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const { shot, index, localFrame, localDuration } = useActiveShot(props.shots);
  const isHorizontal = props.aspectRatio === "16:9";

  const effectiveDir = resolveEffectiveArtDirection({
    artDirection: props.artDirection
      ? {
          ...props.artDirection,
          surfaceStyle:
            props.artDirection.surfaceStyle === "real-video"
              ? "atelier-canvas"
              : props.artDirection.surfaceStyle,
        }
      : undefined,
    theme: "studio-paper",
    accentColor: props.artDirection?.accentColor || "#E63956",
    highlightColor: props.artDirection?.highlightColor || "#F5C451",
    hasVideo: false,
  });

  const palette = getBeatPalette(
    "studio-paper",
    index,
    effectiveDir.accentColor,
    effectiveDir,
    effectiveDir.highlightColor,
    false,
  );
  const displayFont = getDisplayFontFamily(effectiveDir.fontMood);
  const bodyFont = getBodyFontFamily();

  const avatarConfig: Avatar3DConfig = props.avatar3d ?? {
    skinColor: "#F2C4A2",
    hairColor: "#2A1E1B",
    outfitColor: effectiveDir.accentColor,
    accentColor: effectiveDir.highlightColor,
    accessory: "glasses",
  };

  // Detect speaking activity from exact caption timestamps OR shot dialogue
  const currentMs = (frame / fps) * 1000;
  const hasActiveCaption =
    props.captions.length > 0
      ? props.captions.some((c) => currentMs >= c.startMs && currentMs <= c.endMs)
      : shot.dialogue.trim().length > 0 && localFrame < localDuration - 6;

  const snap = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 200 },
  });
  const titleScale = interpolate(snap, [0, 1], [0.94, 1]);

  const progressPct = Math.min(100, (frame / Math.max(1, durationInFrames - 1)) * 100);

  return (
    <AbsoluteFill>
      <DynamicBackground
        theme="studio-paper"
        artDirection={effectiveDir}
        beatIndex={index}
        accentColor={effectiveDir.accentColor}
        highlightColor={effectiveDir.highlightColor}
        assetBaseUrl={props.assetBaseUrl}
      />

      {shot.engine === "ai-video" ? (
        /* BYOK AI Video Clip Shot (Gemini Omni 1.2 Flash or Google Flow .mp4) */
        <>
          <AbsoluteFill style={{ zIndex: 1 }}>
            {shot.aiVideoSrc ? (
              <Video
                src={resolveMediaUrl(shot.aiVideoSrc, props.assetBaseUrl)}
                muted={shot.aiVideoMuted ?? true}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : shot.aiVideoFirstFrameSrc ? (
              <img
                src={resolveMediaUrl(shot.aiVideoFirstFrameSrc, props.assetBaseUrl)}
                alt={shot.title}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${interpolate(localFrame, [0, localDuration], [1.02, 1.1])})`,
                }}
              />
            ) : null}
            {/* Subtle cinematic legibility scrim over AI video */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(16,14,12,0.58) 0%, rgba(16,14,12,0.08) 38%, rgba(16,14,12,0.08) 64%, rgba(16,14,12,0.68) 100%)",
              }}
            />
          </AbsoluteFill>

          <div
            style={{
              position: "absolute",
              top: isHorizontal ? 54 : 132,
              left: 72,
              right: 72,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 14,
              zIndex: 2,
              transform: `scale(${titleScale})`,
            }}
          >
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "#FFFFFF",
                backgroundColor: effectiveDir.accentColor,
                padding: "9px 24px",
                borderRadius: 999,
              }}
            >
              {shot.eyebrow || `ESCENA ${index + 1} · VIDEO IA`}
            </div>
            {shot.onScreenHeadline ? (
              <h1
                style={{
                  margin: 0,
                  fontFamily: displayFont,
                  fontSize: isHorizontal ? 54 : 60,
                  fontWeight: 700,
                  lineHeight: 1.06,
                  letterSpacing: "-0.025em",
                  textAlign: "center",
                  color: "#FFFFFF",
                  textShadow: "0 4px 20px rgba(0,0,0,0.45)",
                }}
              >
                {shot.onScreenHeadline}
              </h1>
            ) : null}
            {!shot.aiVideoSrc ? (
              <div
                style={{
                  marginTop: isHorizontal ? 32 : 220,
                  padding: "20px 28px",
                  borderRadius: 24,
                  backgroundColor: "rgba(20,18,16,0.72)",
                  border: "1px solid rgba(255,255,255,0.22)",
                  color: "#FFFFFF",
                  fontFamily: bodyFont,
                  fontSize: 24,
                  fontWeight: 600,
                  textAlign: "center",
                  maxWidth: 760,
                }}
              >
                Plano Video IA pendiente · Pulsa «Generar Clip IA» o sube un .mp4 de Google Flow
              </div>
            ) : null}
          </div>
        </>
      ) : shot.engine === "motion-title" ? (
        /* Motion Graphics Title Shot */
        <div
          style={{
            position: "absolute",
            inset: isHorizontal ? "110px 140px 180px" : "220px 80px 440px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 28,
            transform: `scale(${titleScale})`,
          }}
        >
          {shot.eyebrow ? (
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: isHorizontal ? 24 : 26,
                fontWeight: 800,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: palette.badgeText,
                backgroundColor: palette.badgeBg,
                padding: "12px 30px",
                borderRadius: 999,
              }}
            >
              {shot.eyebrow}
            </div>
          ) : null}
          <h1
            style={{
              margin: 0,
              fontFamily: displayFont,
              fontSize: isHorizontal ? 86 : 80,
              fontWeight: 700,
              lineHeight: 1.04,
              letterSpacing: "-0.025em",
              textAlign: "center",
              color: palette.textColor,
            }}
          >
            {shot.onScreenHeadline || shot.title}
          </h1>
          {shot.dialogue ? (
            <p
              style={{
                margin: 0,
                fontFamily: bodyFont,
                fontSize: isHorizontal ? 34 : 34,
                fontWeight: 600,
                lineHeight: 1.35,
                textAlign: "center",
                color: palette.mutedTextColor,
                maxWidth: isHorizontal ? 1200 : 840,
              }}
            >
              {shot.dialogue}
            </p>
          ) : null}
        </div>
      ) : (
        /* 3D Character Story Shot OR 3D Product Macro Reveal */
        <>
          <div
            style={{
              position: "absolute",
              top: isHorizontal ? 54 : 132,
              left: 72,
              right: 72,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 14,
              zIndex: 2,
            }}
          >
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: palette.badgeText,
                backgroundColor: palette.badgeBg,
                padding: "9px 24px",
                borderRadius: 999,
              }}
            >
              {shot.eyebrow || `ESCENA ${index + 1} · ${shot.engine === "product-3d" ? "3D MACRO" : props.avatarName}`}
            </div>
            {shot.onScreenHeadline ? (
              <h1
                style={{
                  margin: 0,
                  fontFamily: displayFont,
                  fontSize: isHorizontal ? 54 : 62,
                  fontWeight: 700,
                  lineHeight: 1.06,
                  letterSpacing: "-0.025em",
                  textAlign: "center",
                  color: palette.textColor,
                }}
              >
                {shot.onScreenHeadline}
              </h1>
            ) : null}
          </div>

          <AbsoluteFill style={{ zIndex: 1 }}>
            <ThreeCanvas
              width={width}
              height={height}
              camera={{
                position: [0, 0.32, isHorizontal ? 6.0 : 9.4],
                fov: isHorizontal ? 38 : 40,
              }}
              style={{ backgroundColor: "transparent" }}
            >
              <Story3DSceneContent
                shot={shot}
                avatarConfig={avatarConfig}
                accentColor={effectiveDir.accentColor}
                highlightColor={effectiveDir.highlightColor}
                localFrame={localFrame}
                localDuration={localDuration}
                isSpeaking={hasActiveCaption}
                resolvedCustomAvatarGlb={
                  avatarConfig.customGlbUrl
                    ? resolveMediaUrl(avatarConfig.customGlbUrl, props.assetBaseUrl)
                    : undefined
                }
                resolvedPropGlb={
                  shot.glbSrc ? resolveMediaUrl(shot.glbSrc, props.assetBaseUrl) : undefined
                }
                resolvedPropTexture={
                  shot.textureImageSrc
                    ? resolveMediaUrl(shot.textureImageSrc, props.assetBaseUrl)
                    : undefined
                }
              />
            </ThreeCanvas>
          </AbsoluteFill>
        </>
      )}

      {/* Top Story Progress Bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 8,
          backgroundColor: palette.isDark ? "rgba(255,255,255,0.18)" : "rgba(22,19,29,0.09)",
          zIndex: 4,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progressPct}%`,
            backgroundColor: effectiveDir.accentColor,
          }}
        />
      </div>

      {/* Synced Captions (or live shot dialogue subtitle) */}
      <CaptionsOverlay
        captions={props.captions}
        accentColor={effectiveDir.accentColor}
        isDarkBackground={palette.isDark}
        fontFamily={bodyFont}
      />

      {props.voiceoverSrc ? (
        <Audio src={resolveMediaUrl(props.voiceoverSrc, props.assetBaseUrl)} volume={1} />
      ) : null}

      {props.musicSrc ? (
        <Audio
          src={resolveMediaUrl(props.musicSrc, props.assetBaseUrl)}
          loop
          volume={(f) => {
            const fadeOutStart = Math.max(0, durationInFrames - fps);
            return interpolate(
              f,
              [0, 10, fadeOutStart, durationInFrames],
              [0, 0.14, 0.14, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            );
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
