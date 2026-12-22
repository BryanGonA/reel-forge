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
import type { ReelBeat, ReelRenderProps } from "../shared/types.ts";
import {
  DynamicBackground,
  getBeatPalette,
  getBodyFontFamily,
  getDisplayFontFamily,
  resolveEffectiveArtDirection,
  resolveMediaUrl,
  type BeatSurfacePalette,
} from "./backgrounds/DynamicBackground.tsx";
import { CaptionsOverlay } from "./CaptionsOverlay.tsx";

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

function formatCompactUrl(raw: string): string {
  if (!raw) return "";
  const clean = raw.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (clean.length <= 34) return clean;
  try {
    const u = new URL(`https://${clean}`);
    const seg = u.pathname.split("/").filter(Boolean)[0];
    return seg ? `${u.hostname}/${seg}` : u.hostname;
  } catch {
    return `${clean.slice(0, 32)}…`;
  }
}

const SafeFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      top: 152,
      left: 68,
      right: 128,
      bottom: 510,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "flex-start",
      gap: 26,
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

const PillBadge: React.FC<{
  text: string;
  palette: BeatSurfacePalette;
  bodyFont: string;
  transform?: string;
}> = ({ text, palette, bodyFont, transform }) => (
  <div
    style={{
      fontFamily: bodyFont,
      fontSize: 24,
      fontWeight: 800,
      letterSpacing: "0.12em",
      textTransform: "uppercase",
      color: palette.badgeText,
      backgroundColor: palette.badgeBg,
      padding: "11px 28px",
      borderRadius: 999,
      boxShadow: palette.isDark
        ? "0 10px 28px rgba(0,0,0,0.28)"
        : "0 8px 22px rgba(22,19,29,0.10)",
      transform,
    }}
  >
    {text}
  </div>
);

const HeadlineText: React.FC<{
  text: string;
  size: number;
  palette: BeatSurfacePalette;
  displayFont: string;
  transform?: string;
}> = ({ text, size, palette, displayFont, transform }) => (
  <h1
    style={{
      margin: 0,
      fontFamily: displayFont,
      fontSize: size,
      fontWeight: 700,
      lineHeight: 1.04,
      letterSpacing: "-0.025em",
      textAlign: "center",
      color: palette.textColor,
      textShadow: palette.isDark
        ? "0 12px 32px rgba(0,0,0,0.48)"
        : "0 2px 16px rgba(255,255,255,0.55)",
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
  const effectiveDir = resolveEffectiveArtDirection({
    artDirection: props.artDirection,
    theme: props.backgroundTheme,
    accentColor: props.accentColor,
    highlightColor: props.highlightColor,
    hasVideo: Boolean(props.backgroundVideoSrc),
  });
  const palette = getBeatPalette(
    props.backgroundTheme,
    index,
    effectiveDir.accentColor,
    effectiveDir,
    effectiveDir.highlightColor,
    Boolean(props.backgroundVideoSrc),
  );
  const displayFont = getDisplayFontFamily(effectiveDir.fontMood);
  const bodyFont = getBodyFontFamily();

  const progressPct = Math.min(
    100,
    Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100),
  );
  const flashOpacity =
    index > 0 && localFrame < 3
      ? interpolate(localFrame, [0, 3], [0.16, 0], { extrapolateRight: "clamp" })
      : 0;

  const snap = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 220 },
  });

  // Frame 0 is immediately readable at full opacity (short-form-video retention rule)
  const frame0Scale = interpolate(snap, [0, 1], [0.96, 1]);

  return (
    <AbsoluteFill>
      <DynamicBackground
        theme={props.backgroundTheme}
        artDirection={effectiveDir}
        beatIndex={index}
        accentColor={effectiveDir.accentColor}
        highlightColor={effectiveDir.highlightColor}
        videoSrc={props.backgroundVideoSrc}
        assetBaseUrl={props.assetBaseUrl}
      />

      <SafeFrame>
        {beat.layout === "hook" ? (
          <>
            <PillBadge
              text={beat.eyebrow}
              palette={palette}
              bodyFont={bodyFont}
              transform={`scale(${frame0Scale})`}
            />

            <HeadlineText
              text={beat.headline}
              size={76}
              palette={palette}
              displayFont={displayFont}
              transform={`scale(${frame0Scale})`}
            />

            {beat.imageSrc ? (
              <div
                style={{
                  marginTop: 10,
                  width: 630,
                  height: 630,
                  borderRadius: palette.cornerRadius + 8,
                  border: `${palette.frameBorderWidth}px solid ${palette.cardBorder}`,
                  backgroundColor: palette.cardBg,
                  overflow: "hidden",
                  boxShadow: palette.frameShadow,
                  transform: `scale(${frame0Scale})`,
                }}
              >
                <Img
                  src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    transform: `scale(${interpolate(localFrame, [0, localDuration], [1.02, 1.11], { extrapolateRight: "clamp" })})`,
                  }}
                />
              </div>
            ) : null}
          </>
        ) : beat.layout === "versus" ? (
          <>
            <PillBadge text={beat.eyebrow} palette={palette} bodyFont={bodyFont} />

            <div
              style={{
                width: "100%",
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 28,
              }}
            >
              <div
                style={{
                  backgroundColor: palette.isDark ? "rgba(255,255,255,0.08)" : "#1C1824",
                  borderRadius: palette.cornerRadius,
                  border: "1.5px solid rgba(255,255,255,0.14)",
                  padding: "40px 38px",
                  transform: `translateX(${interpolate(snap, [0, 1], [-48, 0])}px)`,
                  boxShadow: "0 18px 42px rgba(0,0,0,0.22)",
                }}
              >
                <div style={{ fontFamily: displayFont, fontSize: 52, color: "#FF8596", lineHeight: 1.08 }}>
                  ✕ {beat.badTitle}
                </div>
                <div style={{ fontFamily: bodyFont, fontSize: 30, color: "#DCD4E4", marginTop: 10, fontWeight: 600 }}>
                  {beat.badSub}
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "#FFFFFF",
                  borderRadius: palette.cornerRadius,
                  border: `3px solid ${effectiveDir.accentColor}`,
                  padding: "40px 36px",
                  display: "flex",
                  alignItems: "center",
                  gap: 28,
                  transform: `scale(${interpolate(snap, [0, 1], [0.9, 1])})`,
                  boxShadow: palette.frameShadow,
                }}
              >
                {beat.imageSrc ? (
                  <div
                    style={{
                      width: 210,
                      height: 210,
                      borderRadius: Math.max(16, palette.cornerRadius - 8),
                      overflow: "hidden",
                      flexShrink: 0,
                      border: `3px solid ${effectiveDir.accentColor}`,
                    }}
                  >
                    <Img
                      src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                ) : null}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ fontFamily: displayFont, fontSize: 50, color: "#15121B", lineHeight: 1.06 }}>
                    ✓ {beat.goodTitle}
                  </div>
                  <div
                    style={{
                      fontFamily: bodyFont,
                      fontSize: 28,
                      color: effectiveDir.accentColor,
                      fontWeight: 800,
                    }}
                  >
                    {beat.goodSub}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : beat.layout === "spotlight" ? (
          <>
            <PillBadge
              text={beat.badge}
              palette={palette}
              bodyFont={bodyFont}
              transform={`scale(${interpolate(snap, [0, 1], [0.88, 1])})`}
            />

            <div
              style={{
                position: "relative",
                width: 720,
                height: 720,
                borderRadius: palette.cornerRadius + 10,
                border: `${palette.frameBorderWidth}px solid ${palette.cardBorder}`,
                backgroundColor: palette.cardBg,
                overflow: "hidden",
                boxShadow: palette.frameShadow,
                transform: `scale(${interpolate(snap, [0, 1], [0.9, 1])})`,
              }}
            >
              <Img
                src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${interpolate(localFrame, [0, 8, localDuration], [1.18, 1.03, beat.zoomTo], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })})`,
                }}
              />

              {beat.priceLabel ? (
                <div
                  style={{
                    position: "absolute",
                    bottom: 24,
                    left: 24,
                    fontFamily: bodyFont,
                    fontSize: 36,
                    fontWeight: 800,
                    fontVariantNumeric: "tabular-nums",
                    color: "#FFFFFF",
                    backgroundColor: effectiveDir.accentColor,
                    padding: "13px 28px",
                    borderRadius: 18,
                    boxShadow: "0 12px 28px rgba(0,0,0,0.28)",
                  }}
                >
                  {beat.priceLabel}
                </div>
              ) : null}
            </div>

            <HeadlineText
              text={beat.headline}
              size={58}
              palette={palette}
              displayFont={displayFont}
            />
          </>
        ) : beat.layout === "collage" ? (
          <>
            <PillBadge text={beat.badge} palette={palette} bodyFont={bodyFont} />

            <HeadlineText
              text={beat.headline}
              size={60}
              palette={palette}
              displayFont={displayFont}
            />

            <div
              style={{
                position: "relative",
                width: "100%",
                height: 560,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 16,
                  top: 20,
                  width: 430,
                  height: 430,
                  borderRadius: palette.cornerRadius + 6,
                  border: `${palette.frameBorderWidth}px solid ${palette.cardBorder}`,
                  overflow: "hidden",
                  backgroundColor: palette.cardBg,
                  boxShadow: palette.frameShadow,
                  transform: `scale(${interpolate(snap, [0, 1], [0.88, 1])}) rotate(-3deg)`,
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
                  right: 16,
                  bottom: 12,
                  width: 430,
                  height: 430,
                  borderRadius: palette.cornerRadius + 6,
                  border: `4px solid ${effectiveDir.accentColor}`,
                  overflow: "hidden",
                  backgroundColor: palette.cardBg,
                  boxShadow: palette.frameShadow,
                  transform: `scale(${interpolate(snap, [0, 1], [0.88, 1])}) rotate(3deg)`,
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
                  fontSize: 28,
                  fontWeight: 800,
                  color: palette.badgeText,
                  backgroundColor: palette.badgeBg,
                  padding: "12px 28px",
                  borderRadius: 999,
                }}
              >
                {beat.sublabel}
              </div>
            ) : null}
          </>
        ) : (
          <>
            <PillBadge
              text={beat.badge}
              palette={palette}
              bodyFont={bodyFont}
              transform={`scale(${interpolate(snap, [0, 1], [0.9, 1])})`}
            />

            <HeadlineText
              text={beat.headline}
              size={72}
              palette={palette}
              displayFont={displayFont}
            />

            {beat.imageSrc ? (
              <div
                style={{
                  marginTop: 8,
                  width: 620,
                  height: 620,
                  borderRadius: palette.cornerRadius + 8,
                  border: `${palette.frameBorderWidth}px solid ${palette.cardBorder}`,
                  backgroundColor: palette.cardBg,
                  overflow: "hidden",
                  boxShadow: palette.frameShadow,
                  position: "relative",
                }}
              >
                <Img
                  src={resolveMediaUrl(beat.imageSrc, props.assetBaseUrl)}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
                <div
                  style={{
                    position: "absolute",
                    bottom: 20,
                    left: 20,
                    right: 20,
                    backgroundColor: "rgba(20, 17, 27, 0.92)",
                    borderRadius: 22,
                    border: `2px solid ${effectiveDir.accentColor}`,
                    padding: "16px 22px",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontFamily: bodyFont, fontSize: 30, fontWeight: 800, color: effectiveDir.highlightColor }}>
                    {beat.handle || props.brandName}
                  </div>
                  {beat.storeUrl ? (
                    <div style={{ fontFamily: bodyFont, fontSize: 22, fontWeight: 600, color: "#FAF8F5", marginTop: 4 }}>
                      {formatCompactUrl(beat.storeUrl)}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div
                style={{
                  marginTop: 28,
                  width: "92%",
                  backgroundColor: palette.isDark ? "rgba(255,255,255,0.08)" : "#16131D",
                  borderRadius: palette.cornerRadius,
                  border: `2px solid ${effectiveDir.accentColor}`,
                  padding: "36px 32px",
                  textAlign: "center",
                  boxShadow: palette.frameShadow,
                }}
              >
                <div style={{ fontFamily: displayFont, fontSize: 44, fontWeight: 700, color: effectiveDir.highlightColor }}>
                  {beat.handle || props.brandName}
                </div>
                {beat.storeUrl ? (
                  <div style={{ fontFamily: bodyFont, fontSize: 26, fontWeight: 600, color: "#FAF8F5", marginTop: 10 }}>
                    {formatCompactUrl(beat.storeUrl)}
                  </div>
                ) : null}
              </div>
            )}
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
          height: 8,
          backgroundColor: palette.isDark ? "rgba(255,255,255,0.18)" : "rgba(22,19,29,0.09)",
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

      <CaptionsOverlay
        captions={props.captions}
        accentColor={effectiveDir.accentColor}
        isDarkBackground={palette.isDark}
        fontFamily={bodyFont}
      />

      {props.avatarImageUrl ? (
        <div
          style={{
            position: "absolute",
            top: 44,
            left: 44,
            display: "flex",
            alignItems: "center",
            gap: 14,
            backgroundColor: palette.isDark ? "rgba(22,19,29,0.78)" : "rgba(255,255,255,0.88)",
            border: `2px solid ${effectiveDir.accentColor}`,
            borderRadius: 999,
            padding: "8px 22px 8px 8px",
            boxShadow: "0 10px 28px rgba(0,0,0,0.16)",
          }}
        >
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: "50%",
              overflow: "hidden",
              flexShrink: 0,
            }}
          >
            <Img
              src={resolveMediaUrl(props.avatarImageUrl, props.assetBaseUrl)}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
          <span
            style={{
              fontFamily: bodyFont,
              fontSize: 22,
              fontWeight: 800,
              color: palette.isDark ? "#FAF8F5" : "#16131C",
            }}
          >
            {props.brandName}
          </span>
        </div>
      ) : null}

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
