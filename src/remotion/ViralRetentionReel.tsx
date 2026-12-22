import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Audio } from "@remotion/media";
import { loadFont as loadFredoka } from "@remotion/google-fonts/Fredoka";
import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import type { ReelBeat, ReelRenderProps } from "../shared/types.ts";
import {
  DynamicBackground,
  getBeatPalette,
  resolveMediaUrl,
  type BeatSurfacePalette,
} from "./backgrounds/DynamicBackground.tsx";
import { CaptionsOverlay } from "./CaptionsOverlay.tsx";

const { fontFamily: displayFont } = loadFredoka("normal", {
  weights: ["600", "700"],
  subsets: ["latin"],
});

const { fontFamily: bodyFont } = loadJakarta("normal", {
  weights: ["600", "700", "800"],
  subsets: ["latin"],
});

function useActiveBeat(beats: ReelBeat[]) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  let index = 0;
  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    if (beat && frame >= Math.round(beat.atSeconds * fps)) {
      index = i;
    }
  }

  const current = beats[index] ?? beats[0]!;
  const startFrame = Math.round(current.atSeconds * fps);
  const nextBeat = beats[index + 1];
  const endFrame = nextBeat ? Math.round(nextBeat.atSeconds * fps) : durationInFrames;
  const localFrame = Math.max(0, frame - startFrame);
  const localDuration = Math.max(1, endFrame - startFrame);

  return { index, beat: current, localFrame, localDuration };
}

const SafeFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      top: 150,
      left: 64,
      right: 128,
      bottom: 510,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "flex-start",
      gap: 24,
    }}
  >
    {children}
  </div>
);

const SafeZoneGuide: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <div
      style={{
        position: "absolute",
        left: 90,
        top: 260,
        width: 900,
        height: 1400,
        outline: "3px dashed #38BDF8",
      }}
    />
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 120, background: "rgba(255,0,0,0.16)" }} />
    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 320, background: "rgba(255,0,0,0.16)" }} />
    <div style={{ position: "absolute", top: 120, bottom: 320, right: 0, width: 120, background: "rgba(255,128,0,0.14)" }} />
  </AbsoluteFill>
);

const HeadlineText: React.FC<{
  text: string;
  size: number;
  palette: BeatSurfacePalette;
  transform?: string;
}> = ({ text, size, palette, transform }) => (
  <h1
    style={{
      margin: 0,
      fontFamily: displayFont,
      fontSize: size,
      fontWeight: 700,
      lineHeight: 1.04,
      textAlign: "center",
      color: palette.textColor,
      WebkitTextStroke: palette.isDark ? `3px ${palette.strokeColor}` : "0px transparent",
      paintOrder: "stroke fill",
      textShadow: palette.isDark
        ? "0 10px 28px rgba(0,0,0,0.55)"
        : "0 4px 0 rgba(255,255,255,0.85)",
      transform,
    }}
  >
    {text}
  </h1>
);

export const ViralRetentionReel: React.FC<ReelRenderProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const { index, beat, localFrame, localDuration } = useActiveBeat(props.beats);
  const palette = getBeatPalette(props.backgroundTheme, index, props.accentColor);

  const progressPct = Math.min(
    100,
    Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100),
  );
  const flashOpacity =
    index > 0 && localFrame < 3
      ? interpolate(localFrame, [0, 3], [0.24, 0], { extrapolateRight: "clamp" })
      : 0;

  const snap = spring({
    frame: localFrame,
    fps,
    config: { damping: 11, stiffness: 250 },
  });

  const frame0Scale = interpolate(snap, [0, 1], [0.94, 1]);

  return (
    <AbsoluteFill>
      <DynamicBackground
        theme={props.backgroundTheme}
        beatIndex={index}
        accentColor={props.accentColor}
        highlightColor={props.highlightColor}
        videoSrc={props.backgroundVideoSrc}
        assetBaseUrl={props.assetBaseUrl}
      />

      <SafeFrame>
        {beat.layout === "hook" ? (
          <>
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 28,
                fontWeight: 900,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "#171320",
                backgroundColor: props.highlightColor,
                padding: "12px 30px",
                borderRadius: 16,
                border: "5px solid #171320",
                boxShadow: "6px 6px 0 #171320",
                transform: `scale(${frame0Scale}) rotate(-2.5deg)`,
              }}
            >
              {beat.eyebrow}
            </div>

            <HeadlineText
              text={beat.headline}
              size={76}
              palette={palette}
              transform={`scale(${frame0Scale})`}
            />

            {beat.imageSrc ? (
              <div
                style={{
                  marginTop: 8,
                  width: 630,
                  height: 630,
                  borderRadius: 44,
                  border: `12px solid ${palette.isDark ? "#FFFFFF" : "#171320"}`,
                  backgroundColor: "#FFFFFF",
                  overflow: "hidden",
                  boxShadow: palette.isDark
                    ? "0 28px 70px rgba(0,0,0,0.48)"
                    : "14px 14px 0 rgba(23,19,32,0.16)",
                  transform: `scale(${frame0Scale}) rotate(-2deg)`,
                }}
              >
                <Img
                  src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    transform: `scale(${interpolate(localFrame, [0, localDuration], [1.02, 1.12], { extrapolateRight: "clamp" })})`,
                  }}
                />
              </div>
            ) : null}
          </>
        ) : beat.layout === "versus" ? (
          <>
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 28,
                fontWeight: 900,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#FFFFFF",
                backgroundColor: props.accentColor,
                padding: "12px 30px",
                borderRadius: 16,
                border: "5px solid #171320",
                boxShadow: "6px 6px 0 #171320",
                transform: "rotate(2deg)",
              }}
            >
              {beat.eyebrow}
            </div>

            <div
              style={{
                width: "100%",
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 32,
              }}
            >
              <div
                style={{
                  backgroundColor: "#221C2E",
                  borderRadius: 34,
                  border: "5px solid rgba(255,255,255,0.22)",
                  padding: "42px 38px",
                  transform: `translateX(${interpolate(snap, [0, 1], [-70, 0])}px) rotate(-1.5deg)`,
                  boxShadow: "0 18px 44px rgba(0,0,0,0.26)",
                }}
              >
                <div style={{ fontFamily: displayFont, fontSize: 54, color: "#FF7B89", lineHeight: 1.08 }}>
                  ✕ {beat.badTitle}
                </div>
                <div style={{ fontFamily: bodyFont, fontSize: 32, color: "#DCD4E4", marginTop: 10, fontWeight: 600 }}>
                  {beat.badSub}
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "#FFFFFF",
                  borderRadius: 34,
                  border: `8px solid ${props.highlightColor}`,
                  padding: "42px 36px",
                  display: "flex",
                  alignItems: "center",
                  gap: 28,
                  transform: `scale(${interpolate(snap, [0, 1], [0.85, 1])}) rotate(1.5deg)`,
                  boxShadow: "12px 12px 0 rgba(23,19,32,0.22)",
                }}
              >
                {beat.imageSrc ? (
                  <div
                    style={{
                      width: 220,
                      height: 220,
                      borderRadius: 24,
                      overflow: "hidden",
                      flexShrink: 0,
                      border: `5px solid ${props.accentColor}`,
                    }}
                  >
                    <Img
                      src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                ) : null}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ fontFamily: displayFont, fontSize: 52, color: "#171320", lineHeight: 1.06 }}>
                    ✓ {beat.goodTitle}
                  </div>
                  <div style={{ fontFamily: bodyFont, fontSize: 30, color: props.accentColor, fontWeight: 800 }}>
                    {beat.goodSub}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : beat.layout === "spotlight" ? (
          <>
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 28,
                fontWeight: 900,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#171320",
                backgroundColor: props.highlightColor,
                padding: "12px 28px",
                borderRadius: 16,
                border: "5px solid #171320",
                boxShadow: "6px 6px 0 #171320",
                transform: `scale(${interpolate(snap, [0, 1], [0.8, 1])}) rotate(${beat.tiltDeg}deg)`,
              }}
            >
              {beat.badge}
            </div>

            <div
              style={{
                position: "relative",
                width: 740,
                height: 740,
                borderRadius: 46,
                border: `14px solid ${palette.isDark ? "#FFFFFF" : "#171320"}`,
                backgroundColor: "#FFFFFF",
                overflow: "hidden",
                boxShadow: palette.isDark
                  ? "0 30px 76px rgba(0,0,0,0.48)"
                  : "16px 16px 0 rgba(23,19,32,0.16)",
                transform: `scale(${interpolate(snap, [0, 1], [0.86, 1])}) rotate(${beat.tiltDeg}deg)`,
              }}
            >
              <Img
                src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${interpolate(localFrame, [0, 8, localDuration], [1.22, 1.03, beat.zoomTo], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`,
                }}
              />

              {beat.priceLabel ? (
                <div
                  style={{
                    position: "absolute",
                    bottom: 24,
                    left: 24,
                    fontFamily: bodyFont,
                    fontSize: 38,
                    fontWeight: 900,
                    color: "#FFFFFF",
                    backgroundColor: props.accentColor,
                    padding: "14px 30px",
                    borderRadius: 20,
                    border: "5px solid #FFFFFF",
                    boxShadow: "0 12px 28px rgba(0,0,0,0.34)",
                    transform: "rotate(-3deg)",
                  }}
                >
                  {beat.priceLabel}
                </div>
              ) : null}
            </div>

            <HeadlineText text={beat.headline} size={58} palette={palette} />
          </>
        ) : beat.layout === "collage" ? (
          <>
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 28,
                fontWeight: 900,
                color: "#FFFFFF",
                backgroundColor: props.accentColor,
                padding: "12px 28px",
                borderRadius: 16,
                border: "5px solid #171320",
                boxShadow: "6px 6px 0 #171320",
                transform: "rotate(-2deg)",
              }}
            >
              {beat.badge}
            </div>

            <HeadlineText text={beat.headline} size={62} palette={palette} />

            <div
              style={{
                position: "relative",
                width: "100%",
                height: 580,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 10,
                  top: 20,
                  width: 440,
                  height: 440,
                  borderRadius: 38,
                  border: `12px solid ${palette.isDark ? "#FFFFFF" : "#171320"}`,
                  overflow: "hidden",
                  backgroundColor: "#FFFFFF",
                  boxShadow: "0 24px 60px rgba(0,0,0,0.28)",
                  transform: `scale(${interpolate(snap, [0, 1], [0.8, 1])}) rotate(-6deg)`,
                }}
              >
                <Img
                  src={resolveMediaUrl(beat.imageLeftSrc, props.assetBaseUrl)}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </div>
              <div
                style={{
                  position: "absolute",
                  right: 10,
                  bottom: 10,
                  width: 440,
                  height: 440,
                  borderRadius: 38,
                  border: `12px solid ${props.highlightColor}`,
                  overflow: "hidden",
                  backgroundColor: "#FFFFFF",
                  boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
                  transform: `scale(${interpolate(snap, [0, 1], [0.8, 1])}) rotate(6deg)`,
                }}
              >
                <Img
                  src={resolveMediaUrl(beat.imageRightSrc, props.assetBaseUrl)}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </div>
            </div>

            {beat.sublabel ? (
              <div
                style={{
                  fontFamily: bodyFont,
                  fontSize: 30,
                  fontWeight: 800,
                  color: "#171320",
                  backgroundColor: props.highlightColor,
                  padding: "12px 28px",
                  borderRadius: 999,
                  border: "4px solid #171320",
                }}
              >
                {beat.sublabel}
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 28,
                fontWeight: 900,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "#171320",
                backgroundColor: props.highlightColor,
                padding: "12px 30px",
                borderRadius: 16,
                border: "5px solid #171320",
                boxShadow: "6px 6px 0 #171320",
                transform: `scale(${interpolate(snap, [0, 1], [0.86, 1])}) rotate(-2.5deg)`,
              }}
            >
              {beat.badge}
            </div>

            <HeadlineText text={beat.headline} size={72} palette={palette} />

            <div
              style={{
                marginTop: 8,
                width: 630,
                height: 630,
                borderRadius: 44,
                border: `12px solid ${palette.isDark ? "#FFFFFF" : "#171320"}`,
                backgroundColor: "#FFFFFF",
                overflow: "hidden",
                boxShadow: "14px 14px 0 rgba(23,19,32,0.18)",
                transform: "rotate(-2deg)",
                position: "relative",
              }}
            >
              {beat.imageSrc ? (
                <Img
                  src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : null}
              <div
                style={{
                  position: "absolute",
                  bottom: 20,
                  left: 20,
                  right: 20,
                  backgroundColor: "rgba(23, 19, 32, 0.94)",
                  borderRadius: 24,
                  border: `4px solid ${props.accentColor}`,
                  padding: "16px 22px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontFamily: bodyFont, fontSize: 32, fontWeight: 900, color: props.highlightColor }}>
                  {beat.handle || props.brandName}
                </div>
                {beat.storeUrl ? (
                  <div style={{ fontFamily: bodyFont, fontSize: 24, fontWeight: 700, color: "#FFFFFF" }}>
                    {beat.storeUrl}
                  </div>
                ) : null}
              </div>
            </div>
          </>
        )}
      </SafeFrame>

      {flashOpacity > 0 ? (
        <AbsoluteFill
          style={{
            backgroundColor: "#FFFFFF",
            opacity: flashOpacity,
            pointerEvents: "none",
          }}
        />
      ) : null}

      {/* Top progress bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 10,
          backgroundColor: palette.isDark ? "rgba(255,255,255,0.22)" : "rgba(23,19,32,0.12)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progressPct}%`,
            backgroundColor: props.accentColor,
          }}
        />
      </div>

      <CaptionsOverlay
        captions={props.captions}
        accentColor={props.accentColor}
        isDarkBackground={palette.isDark}
        fontFamily={bodyFont}
      />

      {props.showSafeZone ? <SafeZoneGuide /> : null}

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
              [0, 0.16, 0.16, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            );
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
