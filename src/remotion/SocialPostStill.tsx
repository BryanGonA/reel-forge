import React from "react";
import { AbsoluteFill, Img } from "remotion";
import type { PostStillProps } from "../shared/types.ts";
import {
  DynamicBackground,
  getBeatPalette,
  getBodyFontFamily,
  getDisplayFontFamily,
  resolveEffectiveArtDirection,
  resolveMediaUrl,
} from "./backgrounds/DynamicBackground.tsx";

function formatCompactStoreUrl(raw: string): string {
  if (!raw) return "";
  const clean = raw.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (clean.length <= 36) return clean;
  try {
    const u = new URL(`https://${clean}`);
    const seg = u.pathname.split("/").filter(Boolean)[0];
    return seg ? `${u.hostname}/${seg}` : u.hostname;
  } catch {
    return `${clean.slice(0, 34)}…`;
  }
}

export const SocialPostStill: React.FC<PostStillProps> = (props) => {
  const { slide } = props;
  const effectiveTheme =
    props.backgroundTheme === "real-video" ? "studio-paper" : props.backgroundTheme;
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
    theme: effectiveTheme,
    accentColor: props.accentColor,
    highlightColor: props.highlightColor,
    hasVideo: false,
  });

  const palette = getBeatPalette(
    effectiveTheme,
    props.slideIndex,
    props.accentColor,
    effectiveDir,
    props.highlightColor,
    false,
  );
  const displayFont = getDisplayFontFamily(effectiveDir.fontMood);
  const bodyFont = getBodyFontFamily();
  const isSquare = props.format === "1:1";
  const compactUrl = formatCompactStoreUrl(props.storeUrl);

  return (
    <AbsoluteFill>
      <DynamicBackground
        theme={effectiveTheme}
        artDirection={effectiveDir}
        beatIndex={props.slideIndex}
        accentColor={effectiveDir.accentColor}
        highlightColor={effectiveDir.highlightColor}
        assetBaseUrl={props.assetBaseUrl}
      />

      {/* Brand Header Bar */}
      <div
        style={{
          position: "absolute",
          top: 56,
          left: 68,
          right: 68,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 20,
        }}
      >
        <span
          style={{
            fontFamily: bodyFont,
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: palette.textColor,
          }}
        >
          {props.brandName}
        </span>

        {props.totalSlides > 1 ? (
          <span
            style={{
              fontFamily: bodyFont,
              fontSize: 22,
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: palette.badgeText,
              backgroundColor: palette.badgeBg,
              padding: "8px 20px",
              borderRadius: 999,
            }}
          >
            {props.slideIndex + 1} / {props.totalSlides}
          </span>
        ) : null}
      </div>

      {/* Main Editorial Content */}
      <div
        style={{
          position: "absolute",
          top: 136,
          left: 68,
          right: 68,
          bottom: 128,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: isSquare ? 24 : 32,
        }}
      >
        <div
          style={{
            fontFamily: bodyFont,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: palette.badgeText,
            backgroundColor: palette.badgeBg,
            padding: "10px 24px",
            borderRadius: 999,
          }}
        >
          {slide.eyebrow}
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: displayFont,
            fontSize: isSquare ? 64 : 74,
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: "-0.025em",
            textAlign: "center",
            color: palette.textColor,
            maxWidth: 920,
          }}
        >
          {slide.headline}
        </h1>

        {slide.role === "versus" ? (
          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 22 }}>
            <div
              style={{
                backgroundColor: palette.isDark ? "rgba(255,255,255,0.08)" : "#1E1A26",
                borderRadius: palette.cornerRadius,
                padding: "32px 36px",
                border: "1.5px solid rgba(255,255,255,0.14)",
              }}
            >
              <div style={{ fontFamily: displayFont, fontSize: 42, color: "#FF8596" }}>
                ✕ {slide.badTitle || "Sin identidad"}
              </div>
              <div style={{ fontFamily: bodyFont, fontSize: 26, color: "#DCD6E6", marginTop: 8 }}>
                {slide.badSub || "Compites solo por precio"}
              </div>
            </div>
            <div
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: palette.cornerRadius,
                padding: "32px 36px",
                border: `3px solid ${effectiveDir.accentColor}`,
                boxShadow: palette.frameShadow,
              }}
            >
              <div style={{ fontFamily: displayFont, fontSize: 42, color: "#15121B" }}>
                ✓ {slide.goodTitle || "Con tu marca"}
              </div>
              <div
                style={{
                  fontFamily: bodyFont,
                  fontSize: 26,
                  color: effectiveDir.accentColor,
                  fontWeight: 800,
                  marginTop: 8,
                }}
              >
                {slide.goodSub || "Se ve premium y fideliza"}
              </div>
            </div>
          </div>
        ) : slide.imageSrc ? (
          <div
            style={{
              position: "relative",
              width: isSquare ? 430 : 560,
              height: isSquare ? 430 : 560,
              borderRadius: palette.cornerRadius + 8,
              border: `${palette.frameBorderWidth}px solid ${palette.cardBorder}`,
              backgroundColor: palette.cardBg,
              overflow: "hidden",
              boxShadow: palette.frameShadow,
            }}
          >
            <Img
              src={resolveMediaUrl(slide.imageSrc, props.assetBaseUrl)}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
            {slide.priceLabel ? (
              <div
                style={{
                  position: "absolute",
                  bottom: 20,
                  right: 20,
                  fontFamily: bodyFont,
                  fontSize: 32,
                  fontWeight: 800,
                  fontVariantNumeric: "tabular-nums",
                  color: "#FFFFFF",
                  backgroundColor: effectiveDir.accentColor,
                  padding: "12px 24px",
                  borderRadius: 16,
                  boxShadow: "0 10px 24px rgba(0,0,0,0.22)",
                }}
              >
                {slide.priceLabel}
              </div>
            ) : null}
          </div>
        ) : null}

        {slide.body ? (
          <p
            style={{
              margin: 0,
              fontFamily: bodyFont,
              fontSize: isSquare ? 30 : 34,
              fontWeight: 600,
              lineHeight: 1.35,
              textAlign: "center",
              color: palette.mutedTextColor,
              maxWidth: 840,
            }}
          >
            {slide.body}
          </p>
        ) : null}
      </div>

      {/* Footer Bar — guaranteed clean separation & truncation */}
      <div
        style={{
          position: "absolute",
          bottom: 50,
          left: 68,
          right: 68,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 32,
          fontFamily: bodyFont,
          fontSize: 23,
          fontWeight: 700,
          color: palette.mutedTextColor,
        }}
      >
        <span style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
          {props.handle || props.brandName}
        </span>
        <span
          style={{
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            textAlign: "right",
            minWidth: 0,
          }}
        >
          {compactUrl || (props.totalSlides > 1 ? "Desliza →" : "")}
        </span>
      </div>
    </AbsoluteFill>
  );
};
