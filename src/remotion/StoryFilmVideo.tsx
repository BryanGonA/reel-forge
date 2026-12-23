import React from "react";
import { Audio, Video } from "@remotion/media";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  StoryCameraMove,
  StoryFilmRenderProps,
  StoryFilmShot,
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

function getKenBurnsTransform(
  move: StoryCameraMove,
  localFrame: number,
  localDuration: number,
): string {
  const progress = Math.min(1, Math.max(0, localFrame / Math.max(1, localDuration - 1)));
  switch (move) {
    case "dolly-in": {
      const s = interpolate(progress, [0, 1], [1.02, 1.14]);
      return `scale(${s})`;
    }
    case "zoom-out": {
      const s = interpolate(progress, [0, 1], [1.14, 1.02]);
      return `scale(${s})`;
    }
    case "pan-left": {
      const tx = interpolate(progress, [0, 1], [2.5, -2.5]);
      return `scale(1.12) translateX(${tx}%)`;
    }
    case "pan-right": {
      const tx = interpolate(progress, [0, 1], [-2.5, 2.5]);
      return `scale(1.12) translateX(${tx}%)`;
    }
    default:
      return "scale(1.03)";
  }
}

export const StoryFilmVideo: React.FC<StoryFilmRenderProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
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

  const snap = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 200 },
  });
  const titleScale = interpolate(snap, [0, 1], [0.94, 1]);
  const progressPct = Math.min(100, (frame / Math.max(1, durationInFrames - 1)) * 100);

  const resolvedVisualImg = shot.visualImageSrc
    ? resolveMediaUrl(shot.visualImageSrc, props.assetBaseUrl)
    : shot.aiVideoFirstFrameSrc
      ? resolveMediaUrl(shot.aiVideoFirstFrameSrc, props.assetBaseUrl)
      : undefined;
  const resolvedAvatarImg = props.avatarImageUrl
    ? resolveMediaUrl(props.avatarImageUrl, props.assetBaseUrl)
    : undefined;

  const hasDarkMediaBackdrop =
    (shot.engine === "ai-video" && Boolean(shot.aiVideoSrc || resolvedVisualImg)) ||
    (shot.engine === "visual-scene" && Boolean(resolvedVisualImg));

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

      {shot.engine === "motion-title" ? (
        /* Editorial Kinetic Typography Shot */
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
            zIndex: 2,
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
                fontSize: 34,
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
        /* Cinema AI Video Shot OR Higgsfield-Style 2D/3D AI Visual Scene with Ken Burns */
        <>
          <AbsoluteFill style={{ zIndex: 1, overflow: "hidden" }}>
            {shot.engine === "ai-video" && shot.aiVideoSrc ? (
              <Video
                src={resolveMediaUrl(shot.aiVideoSrc, props.assetBaseUrl)}
                muted={shot.aiVideoMuted ?? true}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : resolvedVisualImg ? (
              <img
                src={resolvedVisualImg}
                alt={shot.title}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: getKenBurnsTransform(shot.cameraMove, localFrame, localDuration),
                }}
              />
            ) : null}

            {hasDarkMediaBackdrop ? (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background:
                    "linear-gradient(180deg, rgba(16,14,12,0.58) 0%, rgba(16,14,12,0.06) 36%, rgba(16,14,12,0.06) 64%, rgba(16,14,12,0.72) 100%)",
                }}
              />
            ) : null}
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
                color: hasDarkMediaBackdrop ? "#FFFFFF" : palette.badgeText,
                backgroundColor: hasDarkMediaBackdrop
                  ? effectiveDir.accentColor
                  : palette.badgeBg,
                padding: "9px 24px",
                borderRadius: 999,
              }}
            >
              {shot.eyebrow || `ESCENA ${index + 1} · ${shot.engine === "ai-video" ? "VIDEO IA" : "VISUAL 2D/3D"}`}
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
                  color: hasDarkMediaBackdrop ? "#FFFFFF" : palette.textColor,
                  textShadow: hasDarkMediaBackdrop ? "0 4px 20px rgba(0,0,0,0.45)" : undefined,
                }}
              >
                {shot.onScreenHeadline}
              </h1>
            ) : null}

            {!hasDarkMediaBackdrop ? (
              <div
                style={{
                  marginTop: isHorizontal ? 32 : 210,
                  padding: "26px 34px",
                  borderRadius: 28,
                  backgroundColor: palette.isDark
                    ? "rgba(255,255,255,0.08)"
                    : "rgba(20,18,16,0.06)",
                  border: `1.5px solid ${palette.isDark ? "rgba(255,255,255,0.16)" : "rgba(20,18,16,0.12)"}`,
                  color: palette.textColor,
                  fontFamily: bodyFont,
                  fontSize: 24,
                  fontWeight: 600,
                  lineHeight: 1.4,
                  textAlign: "center",
                  maxWidth: 780,
                }}
              >
                {shot.engine === "ai-video"
                  ? "Plano Video IA listo · Pulsa «Generar Clip IA» o sube un .mp4 de Google Flow"
                  : "Escena Visual 2D/3D lista · Pulsa «Generar Imagen 2D/3D (Nano Banana)» o elige una foto de tu galería"}
              </div>
            ) : null}
          </div>

          {resolvedAvatarImg ? (
            <div
              style={{
                position: "absolute",
                top: isHorizontal ? 36 : 44,
                right: 44,
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "8px 18px 8px 8px",
                borderRadius: 999,
                backgroundColor: "rgba(18,16,14,0.72)",
                border: "1px solid rgba(255,255,255,0.2)",
                zIndex: 3,
              }}
            >
              <img
                src={resolvedAvatarImg}
                alt={props.avatarName}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  objectFit: "cover",
                  border: `2px solid ${effectiveDir.accentColor}`,
                }}
              />
              <span
                style={{
                  fontFamily: bodyFont,
                  fontSize: 20,
                  fontWeight: 700,
                  color: "#FFFFFF",
                }}
              >
                {props.avatarName}
              </span>
            </div>
          ) : null}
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
          backgroundColor:
            hasDarkMediaBackdrop || palette.isDark
              ? "rgba(255,255,255,0.2)"
              : "rgba(22,19,29,0.09)",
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

      {/* Synced Captions */}
      <CaptionsOverlay
        captions={props.captions}
        accentColor={effectiveDir.accentColor}
        isDarkBackground={hasDarkMediaBackdrop || palette.isDark}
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
