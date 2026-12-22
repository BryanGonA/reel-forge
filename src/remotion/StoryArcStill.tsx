import React from "react";
import { AbsoluteFill, Img } from "remotion";
import type { StoryStillProps } from "../shared/types.ts";
import {
  DynamicBackground,
  getBeatPalette,
  getBodyFontFamily,
  getDisplayFontFamily,
  resolveEffectiveArtDirection,
  resolveMediaUrl,
} from "./backgrounds/DynamicBackground.tsx";

export const StoryArcStill: React.FC<StoryStillProps> = (props) => {
  const { frame } = props;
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
    accentColor: props.accentColor,
    highlightColor: props.highlightColor,
    hasVideo: false,
  });

  const palette = getBeatPalette(
    "studio-paper",
    props.frameIndex,
    effectiveDir.accentColor,
    effectiveDir,
    effectiveDir.highlightColor,
    false,
  );
  const displayFont = getDisplayFontFamily(effectiveDir.fontMood);
  const bodyFont = getBodyFontFamily();

  return (
    <AbsoluteFill>
      <DynamicBackground
        theme="studio-paper"
        artDirection={effectiveDir}
        beatIndex={props.frameIndex}
        accentColor={effectiveDir.accentColor}
        highlightColor={effectiveDir.highlightColor}
        assetBaseUrl={props.assetBaseUrl}
      />

      {/* Story Progress Indicators (visual guide inside top safe area) */}
      <div
        style={{
          position: "absolute",
          top: 96,
          left: 64,
          right: 64,
          display: "flex",
          gap: 10,
        }}
      >
        {Array.from({ length: props.totalFrames }).map((_, idx) => (
          <div
            key={idx}
            style={{
              flex: 1,
              height: 6,
              borderRadius: 999,
              backgroundColor:
                idx <= props.frameIndex
                  ? effectiveDir.accentColor
                  : palette.isDark
                    ? "rgba(255,255,255,0.22)"
                    : "rgba(22,19,29,0.12)",
            }}
          />
        ))}
      </div>

      {/* Main Story Safe Container (respects top 170px & bottom 260px IG UI) */}
      <div
        style={{
          position: "absolute",
          top: 168,
          left: 70,
          right: 70,
          bottom: 240,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 32,
        }}
      >
        {/* Optional Persistent Brand Avatar + Step Pill */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {frame.avatarImageSrc ? (
            <div
              style={{
                width: 92,
                height: 92,
                borderRadius: "50%",
                overflow: "hidden",
                border: `4px solid ${effectiveDir.accentColor}`,
                boxShadow: "0 10px 26px rgba(0,0,0,0.18)",
                flexShrink: 0,
              }}
            >
              <Img
                src={resolveMediaUrl(frame.avatarImageSrc, props.assetBaseUrl)}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </div>
          ) : null}
          <div
            style={{
              fontFamily: bodyFont,
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: palette.badgeText,
              backgroundColor: palette.badgeBg,
              padding: "12px 28px",
              borderRadius: 999,
            }}
          >
            {frame.stepLabel}
          </div>
        </div>

        {/* Main Story Headline */}
        <h1
          style={{
            margin: 0,
            fontFamily: displayFont,
            fontSize: 78,
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: "-0.025em",
            textAlign: "center",
            color: palette.textColor,
            maxWidth: 920,
          }}
        >
          {frame.headline}
        </h1>

        {/* Visual Media Card */}
        {frame.imageSrc ? (
          <div
            style={{
              width: 680,
              height: 540,
              borderRadius: palette.cornerRadius + 8,
              border: `${palette.frameBorderWidth}px solid ${palette.cardBorder}`,
              backgroundColor: palette.cardBg,
              overflow: "hidden",
              boxShadow: palette.frameShadow,
            }}
          >
            <Img
              src={resolveMediaUrl(frame.imageSrc, props.assetBaseUrl)}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
        ) : null}

        {/* Supporting Copy */}
        {frame.body ? (
          <p
            style={{
              margin: 0,
              fontFamily: bodyFont,
              fontSize: 36,
              fontWeight: 600,
              lineHeight: 1.34,
              textAlign: "center",
              color: palette.mutedTextColor,
              maxWidth: 860,
            }}
          >
            {frame.body}
          </p>
        ) : null}

        {/* Interactive Poll Mockup Card (for hook-poll frames) */}
        {frame.kind === "hook-poll" && (frame.pollOptionA || frame.pollOptionB) ? (
          <div
            style={{
              width: "90%",
              backgroundColor: "#FFFFFF",
              borderRadius: 28,
              padding: "28px 30px",
              boxShadow: "0 22px 50px rgba(22,19,29,0.16)",
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div
              style={{
                fontFamily: bodyFont,
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#5C5468",
                textAlign: "center",
              }}
            >
              ENCUESTA INTERACTIVA
            </div>
            <div
              style={{
                backgroundColor: "#F5F2EC",
                borderRadius: 18,
                padding: "22px 26px",
                fontFamily: bodyFont,
                fontSize: 30,
                fontWeight: 700,
                color: "#16131C",
                textAlign: "center",
              }}
            >
              A · {frame.pollOptionA || "Sí, totalmente"}
            </div>
            <div
              style={{
                backgroundColor: effectiveDir.accentColor,
                borderRadius: 18,
                padding: "22px 26px",
                fontFamily: bodyFont,
                fontSize: 30,
                fontWeight: 800,
                color: "#FFFFFF",
                textAlign: "center",
              }}
            >
              B · {frame.pollOptionB || "Quiero cambiarlo hoy"}
            </div>
          </div>
        ) : null}

        {/* DM / Sticker Callout Card */}
        {(frame.stickerPrompt || frame.ctaLabel) ? (
          <div
            style={{
              backgroundColor: palette.isDark ? "rgba(255,255,255,0.10)" : "#16131C",
              border: `2.5px solid ${effectiveDir.accentColor}`,
              borderRadius: 26,
              padding: "24px 40px",
              textAlign: "center",
              boxShadow: "0 18px 44px rgba(0,0,0,0.22)",
            }}
          >
            {frame.stickerPrompt ? (
              <div
                style={{
                  fontFamily: displayFont,
                  fontSize: 36,
                  fontWeight: 700,
                  color: effectiveDir.highlightColor,
                }}
              >
                {frame.stickerPrompt}
              </div>
            ) : null}
            {frame.ctaLabel ? (
              <div
                style={{
                  fontFamily: bodyFont,
                  fontSize: 26,
                  fontWeight: 700,
                  color: "#FAF8F5",
                  marginTop: frame.stickerPrompt ? 6 : 0,
                }}
              >
                {frame.ctaLabel}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Subtle Brand Footer inside Story safe zone */}
      <div
        style={{
          position: "absolute",
          bottom: 146,
          left: 70,
          right: 70,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: bodyFont,
          fontSize: 24,
          fontWeight: 700,
          color: palette.mutedTextColor,
        }}
      >
        <span>{props.handle || props.brandName}</span>
        <span>
          {props.frameIndex + 1} / {props.totalFrames}
        </span>
      </div>
    </AbsoluteFill>
  );
};
