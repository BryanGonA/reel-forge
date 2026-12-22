import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import { loadFont as loadBricolage } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadFredoka } from "@remotion/google-fonts/Fredoka";
import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadSyne } from "@remotion/google-fonts/Syne";
import {
  ensureReadableArtDirection,
  isDarkHex,
  pickReadableInk,
  pickReadableMutedInk,
} from "../../shared/art-direction.ts";
import type { ArtDirection, ArtDirectionFontMood, BackgroundTheme } from "../../shared/types.ts";

const FONT_FAMILIES = {
  playful: loadFredoka("normal", { weights: ["600", "700"], subsets: ["latin"] }).fontFamily,
  editorial: loadFraunces("normal", { weights: ["600", "700"], subsets: ["latin"] }).fontFamily,
  modern: loadBricolage("normal", { weights: ["600", "700", "800"], subsets: ["latin"] }).fontFamily,
  bold: loadSyne("normal", { weights: ["700", "800"], subsets: ["latin"] }).fontFamily,
  body: loadJakarta("normal", { weights: ["500", "600", "700", "800"], subsets: ["latin"] }).fontFamily,
};

export function getDisplayFontFamily(mood?: ArtDirectionFontMood): string {
  if (!mood) return FONT_FAMILIES.modern;
  return FONT_FAMILIES[mood] ?? FONT_FAMILIES.modern;
}

export function getBodyFontFamily(): string {
  return FONT_FAMILIES.body;
}

export interface BeatSurfacePalette {
  isDark: boolean;
  textColor: string;
  mutedTextColor: string;
  cardBg: string;
  cardBorder: string;
  strokeColor: string;
  badgeBg: string;
  badgeText: string;
  cornerRadius: number;
  frameShadow: string;
  frameBorderWidth: number;
}

export function resolveMediaUrl(src: string | undefined, assetBaseUrl?: string): string {
  if (!src) return "";
  if (/^https?:\/\//i.test(src) || /^data:/i.test(src)) return src;
  if (src.startsWith("/workspace-files/")) {
    return assetBaseUrl ? `${assetBaseUrl.replace(/\/+$/, "")}${src}` : src;
  }
  if (assetBaseUrl) {
    return `${assetBaseUrl.replace(/\/+$/, "")}/workspace-files/${src.replace(/^\/+/, "")}`;
  }
  return staticFile(src.replace(/^\/+/, ""));
}

export function resolveEffectiveArtDirection(params: {
  artDirection?: ArtDirection;
  theme?: BackgroundTheme;
  accentColor: string;
  highlightColor: string;
  hasVideo?: boolean;
}): ArtDirection {
  if (params.artDirection) {
    return ensureReadableArtDirection(params.artDirection);
  }
  const theme = params.theme ?? "studio-paper";
  if (theme === "real-video" && params.hasVideo) {
    return ensureReadableArtDirection({
      styleName: "Escena Real",
      surfaceStyle: "real-video",
      canvasBg: "#14111B",
      secondaryBg: "#211C2C",
      accentColor: params.accentColor,
      highlightColor: params.highlightColor,
      fontMood: "modern",
      frameStyle: "floating-glass",
    });
  }
  if (theme === "color-blocks") {
    return ensureReadableArtDirection({
      styleName: "Editorial Cinético",
      surfaceStyle: "kinetic-editorial",
      canvasBg: "#F8F5EF",
      secondaryBg: "#16131D",
      accentColor: params.accentColor,
      highlightColor: params.highlightColor,
      fontMood: "bold",
      frameStyle: "clean-shadow",
    });
  }
  if (theme === "sunlit-mesh") {
    return ensureReadableArtDirection({
      styleName: "Atmósfera Luminosa",
      surfaceStyle: "radiant-mesh",
      canvasBg: "#FAF6F1",
      secondaryBg: "#F2E9E1",
      accentColor: params.accentColor,
      highlightColor: params.highlightColor,
      fontMood: "editorial",
      frameStyle: "clean-shadow",
    });
  }
  return ensureReadableArtDirection({
    styleName: "Atelier Táctil",
    surfaceStyle: "atelier-canvas",
    canvasBg: "#FCF8F2",
    secondaryBg: "#F4EBE0",
    accentColor: params.accentColor,
    highlightColor: params.highlightColor,
    fontMood: "playful",
    frameStyle: "editorial-border",
  });
}

function resolveFrameStyle(dir: ArtDirection, isDark: boolean) {
  switch (dir.frameStyle) {
    case "hairline":
      return {
        borderColor: isDark ? "rgba(255,255,255,0.22)" : "rgba(22,19,29,0.14)",
        borderWidth: 2,
        shadow: isDark
          ? "0 24px 60px rgba(0,0,0,0.45)"
          : "0 20px 48px rgba(22,19,29,0.10)",
      };
    case "editorial-border":
      return {
        borderColor: isDark ? "#FAF8F5" : "#16131D",
        borderWidth: 6,
        shadow: isDark
          ? "0 24px 56px rgba(0,0,0,0.48)"
          : "0 22px 46px rgba(22,19,29,0.14)",
      };
    case "floating-glass":
      return {
        borderColor: isDark ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.8)",
        borderWidth: 3,
        shadow: "0 28px 64px rgba(15,12,24,0.28)",
      };
    case "clean-shadow":
    default:
      return {
        borderColor: isDark ? "rgba(255,255,255,0.16)" : "rgba(22,19,29,0.08)",
        borderWidth: 2,
        shadow: isDark
          ? "0 26px 64px rgba(0,0,0,0.5)"
          : "0 24px 54px rgba(22,19,29,0.12)",
      };
  }
}

export function getBeatPalette(
  theme: BackgroundTheme,
  beatIndex: number,
  accentColor: string,
  artDirection?: ArtDirection,
  highlightColor = "#F5C451",
  hasVideo = false,
): BeatSurfacePalette {
  const dir = resolveEffectiveArtDirection({
    artDirection,
    theme,
    accentColor,
    highlightColor,
    hasVideo,
  });

  if (dir.surfaceStyle === "real-video" && hasVideo) {
    const frame = resolveFrameStyle(dir, true);
    return {
      isDark: true,
      textColor: "#FAF8F5",
      mutedTextColor: "#E8E2F0",
      cardBg: "#FFFFFF",
      cardBorder: frame.borderColor,
      strokeColor: "#14101B",
      badgeBg: dir.highlightColor,
      badgeText: pickReadableInk(dir.highlightColor),
      cornerRadius: dir.cornerRadius,
      frameShadow: frame.shadow,
      frameBorderWidth: frame.borderWidth,
    };
  }

  // Determine active surface color for kinetic-editorial alternating beats
  let activeBg = dir.canvasBg;
  if (dir.surfaceStyle === "kinetic-editorial") {
    const cycle = [dir.canvasBg, dir.secondaryBg, dir.accentColor, dir.canvasBg];
    activeBg = cycle[beatIndex % cycle.length]!;
  }

  const dark = isDarkHex(activeBg);
  const frame = resolveFrameStyle(dir, dark);
  const badgeBg = dark ? dir.highlightColor : dir.accentColor;

  return {
    isDark: dark,
    textColor: pickReadableInk(activeBg, activeBg === dir.canvasBg ? dir.inkColor : undefined),
    mutedTextColor: pickReadableMutedInk(
      activeBg,
      activeBg === dir.canvasBg ? dir.mutedInkColor : undefined,
    ),
    cardBg: dark ? "#FFFFFF" : dir.cardBg,
    cardBorder: frame.borderColor,
    strokeColor: dark ? "#14101B" : "transparent",
    badgeBg,
    badgeText: pickReadableInk(badgeBg),
    cornerRadius: dir.cornerRadius,
    frameShadow: frame.shadow,
    frameBorderWidth: frame.borderWidth,
  };
}

export const DynamicBackground: React.FC<{
  theme: BackgroundTheme;
  artDirection?: ArtDirection;
  beatIndex: number;
  accentColor: string;
  highlightColor: string;
  videoSrc?: string;
  assetBaseUrl?: string;
  muted?: boolean;
}> = ({
  theme,
  artDirection,
  beatIndex,
  accentColor,
  highlightColor,
  videoSrc,
  assetBaseUrl,
  muted = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const dir = resolveEffectiveArtDirection({
    artDirection,
    theme,
    accentColor,
    highlightColor,
    hasVideo: Boolean(videoSrc),
  });

  if (dir.surfaceStyle === "real-video" && videoSrc) {
    return (
      <AbsoluteFill style={{ backgroundColor: "#14101B", overflow: "hidden" }}>
        <Video
          src={resolveMediaUrl(videoSrc, assetBaseUrl)}
          loop
          muted={muted}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(180deg, rgba(16,13,22,0.68) 0%, rgba(16,13,22,0.18) 38%, rgba(16,13,22,0.22) 64%, rgba(16,13,22,0.78) 100%)",
          }}
        />
      </AbsoluteFill>
    );
  }

  if (dir.surfaceStyle === "kinetic-editorial") {
    const cycle = [dir.canvasBg, dir.secondaryBg, dir.accentColor, dir.canvasBg];
    const activeBg = cycle[beatIndex % cycle.length]!;
    const dark = isDarkHex(activeBg);
    const drift = interpolate(Math.sin((frame / fps) * 1.1), [-1, 1], [-18, 18]);

    return (
      <AbsoluteFill style={{ backgroundColor: activeBg, overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            width: 820,
            height: 820,
            borderRadius: "50%",
            background: dark ? `${dir.accentColor}26` : `${dir.highlightColor}24`,
            filter: "blur(110px)",
            top: -260 + drift,
            right: -220,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 34,
            borderRadius: dir.cornerRadius + 10,
            border: `2px solid ${dark ? "rgba(255,255,255,0.09)" : "rgba(22,19,29,0.07)"}`,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (dir.surfaceStyle === "luxury-dark") {
    const driftA = Math.sin((frame / fps) * 0.9) * 38;
    const driftB = Math.cos((frame / fps) * 0.7) * 44;

    return (
      <AbsoluteFill
        style={{
          background: `linear-gradient(160deg, ${dir.canvasBg} 0%, ${dir.secondaryBg} 100%)`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 760,
            height: 760,
            borderRadius: "50%",
            background: `${dir.accentColor}28`,
            filter: "blur(120px)",
            top: -240 + driftA,
            right: -200,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 640,
            height: 640,
            borderRadius: "50%",
            background: `${dir.highlightColor}1F`,
            filter: "blur(120px)",
            bottom: -120 + driftB,
            left: -200,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 36,
            borderRadius: dir.cornerRadius,
            border: "1px solid rgba(255,255,255,0.11)",
          }}
        />
      </AbsoluteFill>
    );
  }

  if (dir.surfaceStyle === "soft-split") {
    const shift = Math.sin((frame / fps) * 0.8) * 16;
    return (
      <AbsoluteFill style={{ backgroundColor: dir.canvasBg, overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            left: -120,
            right: -120,
            bottom: -160 + shift,
            height: "48%",
            backgroundColor: dir.secondaryBg,
            transform: "rotate(-4deg)",
            borderTop: `2px solid ${dir.accentColor}28`,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 620,
            height: 620,
            borderRadius: "50%",
            background: `${dir.accentColor}1A`,
            filter: "blur(95px)",
            top: -180,
            right: -160,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (dir.surfaceStyle === "radiant-mesh") {
    const driftA = Math.sin((frame / fps) * 1.1) * 48;
    const driftB = Math.cos((frame / fps) * 0.9) * 52;

    return (
      <AbsoluteFill
        style={{
          background: `linear-gradient(155deg, ${dir.canvasBg} 0%, ${dir.secondaryBg} 100%)`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 820,
            height: 820,
            borderRadius: "50%",
            background: `${dir.accentColor}2B`,
            filter: "blur(110px)",
            top: -240 + driftA,
            right: -200,
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 760,
            height: 760,
            borderRadius: "50%",
            background: `${dir.highlightColor}36`,
            filter: "blur(115px)",
            bottom: 40 + driftB,
            left: -210,
          }}
        />
      </AbsoluteFill>
    );
  }

  // Default: `atelier-canvas` — bespoke warm studio surface with subtle architectural framing
  const drift = interpolate(Math.sin((frame / fps) * 1.2), [-1, 1], [-14, 14]);
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(168deg, ${dir.canvasBg} 0%, ${dir.secondaryBg} 100%)`,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 680,
          height: 680,
          borderRadius: "50%",
          background: `${dir.accentColor}1E`,
          filter: "blur(95px)",
          top: -200 + drift,
          left: -170,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 660,
          height: 660,
          borderRadius: "50%",
          background: `${dir.highlightColor}2B`,
          filter: "blur(100px)",
          bottom: 100 - drift,
          right: -190,
        }}
      />
      {/* Clean editorial margin rule */}
      <div
        style={{
          position: "absolute",
          inset: 34,
          borderRadius: dir.cornerRadius + 8,
          border: `1.5px solid ${isDarkHex(dir.canvasBg) ? "rgba(255,255,255,0.12)" : "rgba(22,19,29,0.08)"}`,
        }}
      />
    </AbsoluteFill>
  );
};
