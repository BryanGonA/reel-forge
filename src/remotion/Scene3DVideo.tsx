import React, { useEffect, useMemo, useState } from "react";
import { ThreeCanvas } from "@remotion/three";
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
import type { Scene3DProps } from "../shared/types.ts";
import {
  DynamicBackground,
  getBeatPalette,
  getBodyFontFamily,
  getDisplayFontFamily,
  resolveEffectiveArtDirection,
  resolveMediaUrl,
} from "./backgrounds/DynamicBackground.tsx";

function useOptionalTexture(url?: string): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!url) {
      setTexture(null);
      return;
    }
    let cancelled = false;
    const handle = delayRender(`load-3d-texture-${url.slice(0, 24)}`);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      url,
      (loaded) => {
        if (!cancelled) {
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.needsUpdate = true;
          setTexture(loaded);
        }
        continueRender(handle);
      },
      undefined,
      () => {
        if (!cancelled) setTexture(null);
        continueRender(handle);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  return texture;
}

function useOptionalGlb(url?: string): THREE.Group | null {
  const [group, setGroup] = useState<THREE.Group | null>(null);

  useEffect(() => {
    if (!url) {
      setGroup(null);
      return;
    }
    let cancelled = false;
    const handle = delayRender(`load-glb-${url.slice(0, 24)}`);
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
          const scale = 2.6 / maxDim;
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

const Studio3DStage: React.FC<{
  preset: Scene3DProps["preset"];
  accentColor: string;
  highlightColor: string;
  cameraMotion: Scene3DProps["cameraMotion"];
  lightingMood: Scene3DProps["lightingMood"];
  textureUrl?: string;
  glbUrl?: string;
}> = ({
  preset,
  accentColor,
  highlightColor,
  cameraMotion,
  lightingMood,
  textureUrl,
  glbUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const texture = useOptionalTexture(textureUrl);
  const glbScene = useOptionalGlb(preset === "custom-glb" ? glbUrl : undefined);

  const entrance = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 160 },
  });

  const progress = frame / Math.max(1, durationInFrames - 1);
  const floatY = Math.sin((frame / fps) * 2.1) * 0.14;

  const rotationY = useMemo(() => {
    if (cameraMotion === "hero-sweep") {
      return interpolate(progress, [0, 0.5, 1], [-0.55, 0.55, -0.55]);
    }
    if (cameraMotion === "float-tilt") {
      return Math.sin(progress * Math.PI * 2) * 0.38;
    }
    return progress * Math.PI * 2;
  }, [cameraMotion, progress]);

  const rotationX =
    cameraMotion === "float-tilt" ? 0.18 + Math.cos(progress * Math.PI * 2) * 0.08 : 0.14;

  const keyLightColor =
    lightingMood === "warm-sunset"
      ? "#FFE0B5"
      : lightingMood === "dramatic-rim"
        ? "#E6ECFF"
        : "#FFFFFF";
  const rimLightIntensity = lightingMood === "dramatic-rim" ? 2.4 : 1.1;

  const entranceScale = interpolate(entrance, [0, 1], [0.82, 0.9]);

  return (
    <>
      <ambientLight intensity={lightingMood === "dramatic-rim" ? 0.45 : 0.85} />
      <directionalLight position={[5, 8, 6]} intensity={1.7} color={keyLightColor} />
      <pointLight position={[-5, 3, -4]} intensity={rimLightIntensity} color={accentColor} />
      <pointLight position={[4, -3, 3]} intensity={0.8} color={highlightColor} />

      <group
        position={[0, -0.32 + floatY, 0]}
        rotation={[rotationX, rotationY, 0]}
        scale={[entranceScale, entranceScale, entranceScale]}
      >
        {preset === "custom-glb" && glbScene ? (
          <primitive object={glbScene} />
        ) : preset === "gift-box" ? (
          <group>
            <mesh>
              <boxGeometry args={[2.1, 2.2, 2.1]} />
              <meshStandardMaterial
                color={texture ? "#FFFFFF" : accentColor}
                map={texture ?? undefined}
                roughness={0.28}
                metalness={0.12}
              />
            </mesh>
            {/* Box Lid */}
            <mesh position={[0, 1.18, 0]}>
              <boxGeometry args={[2.22, 0.28, 2.22]} />
              <meshStandardMaterial color={highlightColor} roughness={0.32} metalness={0.18} />
            </mesh>
            {/* Vertical Accent Ribbon */}
            <mesh position={[0, 0.05, 0]}>
              <boxGeometry args={[0.32, 2.52, 2.26]} />
              <meshStandardMaterial color={accentColor} roughness={0.25} metalness={0.22} />
            </mesh>
          </group>
        ) : preset === "floating-card" ? (
          <group>
            <mesh>
              <boxGeometry args={[2.3, 3.1, 0.16]} />
              <meshStandardMaterial
                color={texture ? "#FFFFFF" : accentColor}
                map={texture ?? undefined}
                roughness={0.22}
                metalness={0.15}
              />
            </mesh>
            {/* Metallic trim frame */}
            <mesh position={[0, 0, -0.02]}>
              <boxGeometry args={[2.42, 3.22, 0.1]} />
              <meshStandardMaterial color={highlightColor} roughness={0.2} metalness={0.65} />
            </mesh>
          </group>
        ) : preset === "pedestal-showcase" ? (
          <group position={[0, -0.25, 0]}>
            {/* Lower Plinth */}
            <mesh position={[0, -1.05, 0]}>
              <cylinderGeometry args={[1.65, 1.8, 0.45, 48]} />
              <meshStandardMaterial color="#1E1A28" roughness={0.35} metalness={0.3} />
            </mesh>
            {/* Accent Ring */}
            <mesh position={[0, -0.78, 0]}>
              <cylinderGeometry args={[1.3, 1.3, 0.12, 48]} />
              <meshStandardMaterial color={accentColor} roughness={0.25} metalness={0.45} />
            </mesh>
            {/* Floating Hero Emblem */}
            <mesh position={[0, 0.55, 0]}>
              <boxGeometry args={[1.85, 1.85, 0.24]} />
              <meshStandardMaterial
                color={texture ? "#FFFFFF" : highlightColor}
                map={texture ?? undefined}
                roughness={0.2}
                metalness={0.15}
              />
            </mesh>
          </group>
        ) : (
          /* Default: `bottle-label` — studio bottle with wrapped product label */
          <group position={[0, -0.1, 0]}>
            {/* Translucent Bottle Body */}
            <mesh>
              <cylinderGeometry args={[0.92, 0.92, 2.75, 48]} />
              <meshPhysicalMaterial
                color="#F6F9FC"
                roughness={0.12}
                metalness={0.05}
                transmission={0.35}
                transparent
                opacity={0.94}
              />
            </mesh>
            {/* Wrapped Brand Label */}
            <mesh position={[0, -0.08, 0]}>
              <cylinderGeometry args={[0.945, 0.945, 1.38, 48, 1, true]} />
              <meshStandardMaterial
                color={texture ? "#FFFFFF" : accentColor}
                map={texture ?? undefined}
                roughness={0.3}
                metalness={0.08}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Shoulder Taper */}
            <mesh position={[0, 1.56, 0]}>
              <cylinderGeometry args={[0.42, 0.92, 0.38, 48]} />
              <meshStandardMaterial color="#EEF3F8" roughness={0.16} metalness={0.08} />
            </mesh>
            {/* Branded Cap */}
            <mesh position={[0, 1.96, 0]}>
              <cylinderGeometry args={[0.45, 0.45, 0.42, 48]} />
              <meshStandardMaterial color={accentColor} roughness={0.28} metalness={0.2} />
            </mesh>
          </group>
        )}
      </group>
    </>
  );
};

export const Scene3DVideo: React.FC<Scene3DProps> = (props) => {
  const { width, height } = useVideoConfig();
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
    0,
    effectiveDir.accentColor,
    effectiveDir,
    effectiveDir.highlightColor,
    false,
  );
  const displayFont = getDisplayFontFamily(effectiveDir.fontMood);
  const bodyFont = getBodyFontFamily();

  const resolvedTexture = props.textureImageSrc
    ? resolveMediaUrl(props.textureImageSrc, props.assetBaseUrl)
    : undefined;
  const resolvedGlb = props.glbSrc
    ? resolveMediaUrl(props.glbSrc, props.assetBaseUrl)
    : undefined;

  return (
    <AbsoluteFill>
      <DynamicBackground
        theme="studio-paper"
        artDirection={effectiveDir}
        beatIndex={0}
        accentColor={effectiveDir.accentColor}
        highlightColor={effectiveDir.highlightColor}
        assetBaseUrl={props.assetBaseUrl}
      />

      {/* Top Editorial Header */}
      <div
        style={{
          position: "absolute",
          top: 132,
          left: 72,
          right: 72,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
          zIndex: 2,
        }}
      >
        <div
          style={{
            fontFamily: bodyFont,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: palette.badgeText,
            backgroundColor: palette.badgeBg,
            padding: "10px 26px",
            borderRadius: 999,
          }}
        >
          {props.brandName} · 3D STUDIO
        </div>
        <h1
          style={{
            margin: 0,
            fontFamily: displayFont,
            fontSize: 68,
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: "-0.025em",
            textAlign: "center",
            color: palette.textColor,
          }}
        >
          {props.headline}
        </h1>
      </div>

      {/* Deterministic Three.js 3D Stage */}
      <AbsoluteFill style={{ zIndex: 1 }}>
        <ThreeCanvas
          width={width}
          height={height}
          camera={{ position: [0, 0.25, 9.6], fov: 38 }}
          style={{ backgroundColor: "transparent" }}
        >
          <Studio3DStage
            preset={props.preset}
            accentColor={effectiveDir.accentColor}
            highlightColor={effectiveDir.highlightColor}
            cameraMotion={props.cameraMotion}
            lightingMood={props.lightingMood}
            textureUrl={resolvedTexture}
            glbUrl={resolvedGlb}
          />
        </ThreeCanvas>
      </AbsoluteFill>

      {/* Bottom Safe-Zone Callout */}
      <div
        style={{
          position: "absolute",
          bottom: 240,
          left: 72,
          right: 72,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
          zIndex: 2,
        }}
      >
        {props.priceLabel ? (
          <div
            style={{
              fontFamily: bodyFont,
              fontSize: 34,
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: "#FFFFFF",
              backgroundColor: effectiveDir.accentColor,
              padding: "12px 30px",
              borderRadius: 999,
              boxShadow: "0 14px 32px rgba(0,0,0,0.22)",
            }}
          >
            {props.priceLabel}
          </div>
        ) : null}
        {props.sublabel ? (
          <p
            style={{
              margin: 0,
              fontFamily: bodyFont,
              fontSize: 30,
              fontWeight: 600,
              textAlign: "center",
              color: palette.mutedTextColor,
              maxWidth: 820,
            }}
          >
            {props.sublabel}
          </p>
        ) : null}
        <div
          style={{
            fontFamily: bodyFont,
            fontSize: 24,
            fontWeight: 800,
            color: palette.textColor,
            opacity: 0.85,
          }}
        >
          {props.handle || props.brandName}
        </div>
      </div>
    </AbsoluteFill>
  );
};
