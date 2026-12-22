import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { loadFont as loadFredoka } from "@remotion/google-fonts/Fredoka";
import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import type { PostStillProps } from "../shared/types.ts";
import {
  DynamicBackground,
  getBeatPalette,
  resolveMediaUrl,
} from "./backgrounds/DynamicBackground.tsx";

const { fontFamily: displayFont } = loadFredoka("normal", {
  weights: ["600", "700"],
  subsets: ["latin"],
});

const { fontFamily: bodyFont } = loadJakarta("normal", {
  weights: ["600", "700", "800"],
  subsets: ["latin"],
});

export const SocialPostStill: React.FC<PostStillProps> = (props) => {
  const { slide } = props;
  const effectiveTheme =
    props.backgroundTheme === "real-video" ? "studio-paper" : props.backgroundTheme;
  const palette = getBeatPalette(effectiveTheme, props.slideIndex, props.accentColor);
  const isSquare = props.format === "1:1";

  return (
    <AbsoluteFill>
      <DynamicBackground
        theme={effectiveTheme}
        beatIndex={props.slideIndex}
        accentColor={props.accentColor}
        highlightColor={props.highlightColor}
        assetBaseUrl={props.assetBaseUrl}
      />

      {/* Brand Header Bar */}
      <div
        style={{
          position: "absolute",
          top: 48,
          left: 60,
          right: 60,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontFamily: bodyFont,
            fontSize: 26,
            fontWeight: 900,
            letterSpacing: "0.06em",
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
              fontSize: 24,
              fontWeight: 800,
              color: "#171320",
              backgroundColor: props.highlightColor,
              padding: "8px 22px",
              borderRadius: 999,
              border: "4px solid #171320",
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
          top: 126,
          left: 60,
          right: 60,
          bottom: 120,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: isSquare ? 22 : 30,
        }}
      >
        <div
          style={{
            fontFamily: bodyFont,
            fontSize: 26,
            fontWeight: 900,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: "#171320",
            backgroundColor: props.highlightColor,
            padding: "10px 26px",
            borderRadius: 14,
            border: "4px solid #171320",
            boxShadow: "5px 5px 0 #171320",
            transform: "rotate(-2deg)",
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
            lineHeight: 1.05,
            textAlign: "center",
            color: palette.textColor,
          }}
        >
          {slide.headline}
        </h1>

        {slide.role === "versus" ? (
          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 22 }}>
            <div
              style={{
                backgroundColor: "#221C2E",
                borderRadius: 28,
                padding: "32px 34px",
                border: "4px solid rgba(255,255,255,0.2)",
              }}
            >
              <div style={{ fontFamily: displayFont, fontSize: 44, color: "#FF7B89" }}>
                ✕ {slide.badTitle || "Sin identidad"}
              </div>
              <div style={{ fontFamily: bodyFont, fontSize: 28, color: "#DCD4E4", marginTop: 8 }}>
                {slide.badSub || "Compites solo por precio"}
              </div>
            </div>
            <div
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: 28,
                padding: "32px 34px",
                border: `7px solid ${props.highlightColor}`,
                boxShadow: "10px 10px 0 rgba(23,19,32,0.18)",
              }}
            >
              <div style={{ fontFamily: displayFont, fontSize: 44, color: "#171320" }}>
                ✓ {slide.goodTitle || "Con tu marca"}
              </div>
              <div style={{ fontFamily: bodyFont, fontSize: 28, color: props.accentColor, fontWeight: 800, marginTop: 8 }}>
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
              borderRadius: 40,
              border: `10px solid ${palette.isDark ? "#FFFFFF" : "#171320"}`,
              backgroundColor: "#FFFFFF",
              overflow: "hidden",
              boxShadow: "14px 14px 0 rgba(23,19,32,0.16)",
              transform: "rotate(-1.5deg)",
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
                  fontSize: 34,
                  fontWeight: 900,
                  color: "#FFFFFF",
                  backgroundColor: props.accentColor,
                  padding: "12px 26px",
                  borderRadius: 18,
                  border: "4px solid #FFFFFF",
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
              lineHeight: 1.32,
              textAlign: "center",
              color: palette.mutedTextColor,
              maxWidth: 860,
            }}
          >
            {slide.body}
          </p>
        ) : null}
      </div>

      {/* Footer Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 44,
          left: 60,
          right: 60,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: bodyFont,
          fontSize: 24,
          fontWeight: 800,
          color: palette.mutedTextColor,
        }}
      >
        <span>{props.handle || props.brandName}</span>
        <span>{props.storeUrl || (props.totalSlides > 1 ? "Desliza →" : "")}</span>
      </div>
    </AbsoluteFill>
  );
};
