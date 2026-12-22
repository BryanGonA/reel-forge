import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  createTikTokStyleCaptions,
  type Caption,
  type TikTokPage,
} from "@remotion/captions";

const SWITCH_CAPTIONS_EVERY_MS = 780;

const CaptionPageView: React.FC<{
  page: TikTokPage;
  accentColor: string;
  isDarkBackground: boolean;
  fontFamily: string;
}> = ({ page, accentColor, isDarkBackground, fontFamily }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const currentTimeMs = (frame / fps) * 1000;
  const absoluteTimeMs = page.startMs + currentTimeMs;

  const pagePop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 260, mass: 0.6 },
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: 350,
        paddingLeft: 64,
        paddingRight: 128,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          fontFamily,
          fontSize: 56,
          fontWeight: 900,
          lineHeight: 1.18,
          textAlign: "center",
          textTransform: "uppercase",
          letterSpacing: "-0.01em",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: "8px 12px",
          maxWidth: 880,
          transform: `scale(${0.88 + pagePop * 0.12})`,
        }}
      >
        {page.tokens.map((token, idx) => {
          const isActive =
            token.fromMs <= absoluteTimeMs && token.toMs > absoluteTimeMs;
          const cleanWord = token.text.trim();
          if (!cleanWord) {
            return null;
          }

          return (
            <span
              key={`${token.fromMs}-${idx}`}
              style={{
                display: "inline-block",
                padding: isActive ? "6px 20px" : "4px 8px",
                borderRadius: 18,
                backgroundColor: isActive
                  ? accentColor
                  : isDarkBackground
                    ? "rgba(20, 15, 28, 0.35)"
                    : "rgba(255, 255, 255, 0.85)",
                color: isActive
                  ? "#FFFFFF"
                  : isDarkBackground
                    ? "#FFFFFF"
                    : "#171320",
                transform: isActive
                  ? `scale(1.1) rotate(${idx % 2 === 0 ? -2 : 2}deg)`
                  : "scale(1)",
                WebkitTextStroke:
                  !isActive && isDarkBackground ? "2.5px #140F1C" : "0px transparent",
                paintOrder: "stroke fill",
                boxShadow: isActive
                  ? "0 12px 28px rgba(23, 19, 32, 0.35), 0 0 0 4px #FFFFFF"
                  : isDarkBackground
                    ? "none"
                    : "0 4px 14px rgba(23, 19, 32, 0.1)",
              }}
            >
              {cleanWord}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const CaptionsOverlay: React.FC<{
  captions: Caption[];
  accentColor: string;
  isDarkBackground: boolean;
  fontFamily: string;
}> = ({ captions, accentColor, isDarkBackground, fontFamily }) => {
  const { fps } = useVideoConfig();

  const pages = useMemo(() => {
    if (captions.length === 0) {
      return [];
    }
    return createTikTokStyleCaptions({
      captions,
      combineTokensWithinMilliseconds: SWITCH_CAPTIONS_EVERY_MS,
    }).pages;
  }, [captions]);

  if (pages.length === 0) {
    return null;
  }

  return (
    <AbsoluteFill>
      {pages.map((page, index) => {
        const nextPage = pages[index + 1] ?? null;
        const startFrame = Math.floor((page.startMs / 1000) * fps);
        const rawEndFrame = Math.min(
          nextPage ? Math.ceil((nextPage.startMs / 1000) * fps) : Infinity,
          startFrame + Math.ceil(((SWITCH_CAPTIONS_EVERY_MS + 350) / 1000) * fps),
        );
        const durationInFrames = Math.max(1, rawEndFrame - startFrame);

        return (
          <Sequence
            key={`${page.startMs}-${index}`}
            from={startFrame}
            durationInFrames={durationInFrames}
          >
            <CaptionPageView
              page={page}
              accentColor={accentColor}
              isDarkBackground={isDarkBackground}
              fontFamily={fontFamily}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
