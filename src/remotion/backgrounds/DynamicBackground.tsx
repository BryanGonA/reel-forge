import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import type { BackgroundTheme } from "../../shared/types.ts";

export interface BeatSurfacePalette {
  isDark: boolean;
  textColor: string;
  mutedTextColor: string;
  cardBg: string;
  cardBorder: string;
  strokeColor: string;
}

export function resolveMediaUrl(src: string | undefined, assetBaseUrl?: string): string {
  if (!src) {
    return "";
  }
  if (/^https?:\/\//i.test(src) || /^data:/i.test(src)) {
    return src;
  }
  if (src.startsWith("/workspace-files/")) {
    if (assetBaseUrl) {
      return `${assetBaseUrl.replace(/\/+$/, "")}${src}`;
    }
    return src;
  }
  if (assetBaseUrl) {
    return `${assetBaseUrl.replace(/\/+$/, "")}/workspace-files/${src.replace(/^\/+/, "")}`;
  }
  return staticFile(src.replace(/^\/+/, ""));
}

const COLOR_BLOCK_STEPS = [
  { bg: "#FFF9F0", isDark: false, stripe: "#FFE4D1" }, // Warm artisan cream
  { bg: "#171320", isDark: true, stripe: "#272038" },  // Editorial ink black
  { bg: "#FF3B6B", isDark: true, stripe: "#FF6389" },  // Vibrant coral punch
  { bg: "#FFE600", isDark: false, stripe: "#FFF066" }, // Pop yellow
  { bg: "#171320", isDark: true, stripe: "#2B2240" },  // High-contrast ink
];

export function getBeatPalette(
  theme: BackgroundTheme,
  beatIndex: number,
  accentColor: string,
): BeatSurfacePalette {
  if (theme === "real-video") {
    return {
      isDark: true,
      textColor: "#FFFFFF",
      mutedTextColor: "#F3EDF7",
      cardBg: "#FFFFFF",
      cardBorder: "#FFFFFF",
      strokeColor: "#140F1C",
    };
  }

  if (theme === "color-blocks") {
    const step = COLOR_BLOCK_STEPS[beatIndex % COLOR_BLOCK_STEPS.length]!;
    if (step.isDark) {
      return {
        isDark: true,
        textColor: "#FFFFFF",
        mutedTextColor: "#F6EEF8",
        cardBg: "#FFFFFF",
        cardBorder: "#FFFFFF",
        strokeColor: "#140F1C",
      };
    }
    return {
      isDark: false,
      textColor: "#171320",
      mutedTextColor: "#4C4259",
      cardBg: "#FFFFFF",
      cardBorder: "#171320",
      strokeColor: "transparent",
    };
  }

  // `studio-paper` and `sunlit-mesh`: bright, crisp, tactile editorial look
  return {
    isDark: false,
    textColor: "#171320",
    mutedTextColor: "#534861",
    cardBg: "#FFFFFF",
    cardBorder: theme === "studio-paper" ? "#171320" : `${accentColor}44`,
    strokeColor: "transparent",
  };
}

export const DynamicBackground: React.FC<{
  theme: BackgroundTheme;
  beatIndex: number;
  accentColor: string;
  highlightColor: string;
  videoSrc?: string;
  assetBaseUrl?: string;
  muted?: boolean;
}> = ({
  theme,
  beatIndex,
  accentColor,
  highlightColor,
  videoSrc,
  assetBaseUrl,
  muted = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (theme === "real-video" && videoSrc) {
    return (
      <AbsoluteFill style={{ backgroundColor: "#140F1C", overflow: "hidden" }}>
        <Video
          src={resolveMediaUrl(videoSrc, assetBaseUrl)}
          loop
          muted={muted}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(180deg, rgba(20,15,28,0.62) 0%, rgba(20,15,28,0.16) 38%, rgba(20,15,28,0.18) 64%, rgba(20,15,28,0.72) 100%)",
          }}
        />
      </AbsoluteFill>
    );
  }

  if (theme === "color-blocks") {
    const step = COLOR_BLOCK_STEPS[beatIndex % COLOR_BLOCK_STEPS.length]!;
    const bgColor = beatIndex % COLOR_BLOCK_STEPS.length === 2 ? accentColor : step.bg;
    const shift = (frame * 1.4) % 120;

    return (
      <AbsoluteFill style={{ backgroundColor: bgColor, overflow: "hidden" }}>
        {/* Crisp editorial diagonal rhythm bands */}
        <div
          style={{
            position: "absolute",
            inset: -240,
            backgroundImage: `repeating-linear-gradient(-28deg, transparent, transparent 74px, ${step.stripe}55 74px, ${step.stripe}55 96px)`,
            transform: `translateY(${shift}px)`,
          }}
        />
        {/* Floating tactile shapes */}
        <div
          style={{
            position: "absolute",
            width: 340,
            height: 340,
            borderRadius: 84,
            border: `10px solid ${step.isDark ? "rgba(255,255,255,0.14)" : "rgba(23,19,32,0.08)"}`,
            top: -80,
            right: -90,
            transform: `rotate(${18 + frame * 0.25}deg)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 280,
            height: 280,
            borderRadius: "50%",
            backgroundColor: step.isDark ? `${highlightColor}22` : `${accentColor}16`,
            bottom: 180,
            left: -100,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (theme === "sunlit-mesh") {
    const driftA = Math.sin((frame / fps) * 1.4) * 55;
    const driftB = Math.cos((frame / fps) * 1.1) * 60;

    return (
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(158deg, #FFFBF7 0%, #FFEAF1 48%, #FFF4DC 100%)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 780,
            height: 780,
            borderRadius: "50%",
            background: `${accentColor}30`,
            filter: "blur(95px)",
            top: -220 + driftA,
            right: -180,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 740,
            height: 740,
            borderRadius: "50%",
            background: `${highlightColor}45`,
            filter: "blur(100px)",
            bottom: 40 + driftB,
            left: -200,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 520,
            height: 520,
            borderRadius: "50%",
            background: "#7DD3FC26",
            filter: "blur(90px)",
            top: 640 - driftA * 0.6,
            right: -140,
          }}
        />
      </AbsoluteFill>
    );
  }

  // Default: `studio-paper` — tactile warm artisan notebook / cutting-mat grid
  const gridOffset = (frame * 0.9) % 48;
  const floatY = interpolate(Math.sin((frame / fps) * 2), [-1, 1], [-12, 12]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#FFFBF5", overflow: "hidden" }}>
      {/* Animated subtle drafting/notebook grid */}
      <div
        style={{
          position: "absolute",
          inset: -60,
          backgroundImage:
            "linear-gradient(to right, rgba(23,19,32,0.055) 2px, transparent 2px), linear-gradient(to bottom, rgba(23,19,32,0.055) 2px, transparent 2px)",
          backgroundSize: "48px 48px",
          transform: `translate(${gridOffset}px, ${gridOffset}px)`,
        }}
      />
      {/* Warm corner glow accents */}
      <div
        style={{
          position: "absolute",
          width: 620,
          height: 620,
          borderRadius: "50%",
          background: `${accentColor}1C`,
          filter: "blur(80px)",
          top: -180,
          left: -150,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 640,
          height: 640,
          borderRadius: "50%",
          background: `${highlightColor}30`,
          filter: "blur(85px)",
          bottom: 140,
          right: -170,
        }}
      />
      {/* Minimal floating sticker geometry */}
      <div
        style={{
          position: "absolute",
          top: 130 + floatY,
          left: 36,
          width: 34,
          height: 34,
          borderRadius: 10,
          backgroundColor: accentColor,
          transform: "rotate(18deg)",
          opacity: 0.75,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 260 - floatY,
          right: 138,
          width: 26,
          height: 26,
          borderRadius: "50%",
          backgroundColor: highlightColor,
          border: "4px solid #171320",
        }}
      />
    </AbsoluteFill>
  );
};
