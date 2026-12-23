import React, { useEffect, useState } from "react";
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Avatar3DConfig, AvatarEmotion } from "../../shared/types.ts";

interface CustomGlbAvatarState {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
}

function useOptionalAnimatedGlb(url?: string): CustomGlbAvatarState | null {
  const [state, setState] = useState<CustomGlbAvatarState | null>(null);

  useEffect(() => {
    if (!url) {
      setState(null);
      return;
    }
    let cancelled = false;
    const handle = delayRender(`load-avatar-glb-${url.slice(0, 24)}`);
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
          root.position.set(-center.x * scale, -box.min.y * scale - 1.2, -center.z * scale);

          let mixer: THREE.AnimationMixer | null = null;
          if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(root);
            const action = mixer.clipAction(gltf.animations[0]!);
            action.play();
          }
          setState({ root, mixer });
        }
        continueRender(handle);
      },
      undefined,
      () => {
        if (!cancelled) setState(null);
        continueRender(handle);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  return state;
}

export const Avatar3DCharacter: React.FC<{
  config: Avatar3DConfig;
  emotion: AvatarEmotion;
  isSpeaking: boolean;
  localFrame: number;
  resolvedCustomGlbUrl?: string;
  position?: [number, number, number];
}> = ({
  config,
  emotion,
  isSpeaking,
  localFrame,
  resolvedCustomGlbUrl,
  position = [0, 0, 0],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const customGlb = useOptionalAnimatedGlb(resolvedCustomGlbUrl);

  const t = localFrame / fps;

  // Deterministic seek for custom rigged .glb animations
  if (customGlb?.mixer) {
    customGlb.mixer.setTime(t);
  }

  if (customGlb?.root) {
    return (
      <group position={position}>
        <primitive object={customGlb.root} />
      </group>
    );
  }

  // Stylized Toy-Art / Pixar-inspired procedural 3D storyteller character
  const breatheY = Math.sin(t * 2.4) * 0.04;
  const headNod = isSpeaking ? Math.sin(t * 6.5) * 0.06 : Math.sin(t * 1.8) * 0.025;
  const headYaw =
    emotion === "thinking"
      ? 0.22 + Math.sin(t * 1.4) * 0.08
      : Math.sin(t * 1.9) * 0.14;
  const headTilt =
    emotion === "happy" || emotion === "excited"
      ? Math.sin(t * 3.1) * 0.08
      : emotion === "thinking"
        ? -0.14
        : 0;

  // Deterministic blink every ~3.2s
  const blinkCycle = frame % Math.round(fps * 3.2);
  const eyeScaleY = blinkCycle >= 0 && blinkCycle <= 3 ? 0.12 : emotion === "surprised" ? 1.25 : 1;

  // Procedural lip-sync driven by speech activity
  const mouthOpen = isSpeaking
    ? 0.14 + Math.abs(Math.sin(t * 16) * Math.cos(t * 7.3)) * 0.24
    : emotion === "surprised"
      ? 0.24
      : 0.05;
  const mouthWidth =
    emotion === "happy" || emotion === "excited"
      ? 0.34
      : emotion === "surprised"
        ? 0.2
        : 0.26;

  // Eyebrow tilt per emotion
  const browTilt =
    emotion === "confident"
      ? 0.14
      : emotion === "surprised"
        ? -0.18
        : emotion === "thinking"
          ? 0.1
          : -0.06;
  const browHeight = emotion === "surprised" ? 0.26 : 0.2;

  // Expressive arm gestures per emotion
  const rightArmZ =
    emotion === "excited"
      ? -1.15 + Math.sin(t * 7) * 0.18
      : isSpeaking
        ? -0.55 + Math.sin(t * 5.2) * 0.22
        : -0.26;
  const leftArmZ =
    emotion === "thinking"
      ? 0.95
      : emotion === "excited"
        ? 1.15 - Math.sin(t * 7) * 0.18
        : isSpeaking
          ? 0.42 + Math.cos(t * 4.4) * 0.16
          : 0.26;

  return (
    <group position={[position[0], position[1] + breatheY, position[2]]}>
      {/* Torso / Outfit */}
      <mesh position={[0, -0.55, 0]} castShadow>
        <capsuleGeometry args={[0.52, 0.72, 16, 28]} />
        <meshStandardMaterial color={config.outfitColor} roughness={0.36} metalness={0.08} />
      </mesh>

      {/* Collar Accent Scarf / Badge */}
      <mesh position={[0, -0.02, 0.04]} rotation={[0.12, 0, 0]}>
        <torusGeometry args={[0.38, 0.09, 14, 32]} />
        <meshStandardMaterial color={config.accentColor} roughness={0.28} metalness={0.18} />
      </mesh>

      {/* Left Arm */}
      <group position={[-0.64, -0.28, 0]} rotation={[0.15, 0, leftArmZ]}>
        <mesh position={[0, -0.32, 0]}>
          <capsuleGeometry args={[0.14, 0.48, 12, 18]} />
          <meshStandardMaterial color={config.outfitColor} roughness={0.38} />
        </mesh>
        <mesh position={[0, -0.66, 0]}>
          <sphereGeometry args={[0.16, 20, 20]} />
          <meshStandardMaterial color={config.skinColor} roughness={0.42} />
        </mesh>
      </group>

      {/* Right Arm */}
      <group position={[0.64, -0.28, 0]} rotation={[0.15, 0, rightArmZ]}>
        <mesh position={[0, -0.32, 0]}>
          <capsuleGeometry args={[0.14, 0.48, 12, 18]} />
          <meshStandardMaterial color={config.outfitColor} roughness={0.38} />
        </mesh>
        <mesh position={[0, -0.66, 0]}>
          <sphereGeometry args={[0.16, 20, 20]} />
          <meshStandardMaterial color={config.skinColor} roughness={0.42} />
        </mesh>
      </group>

      {/* Neck */}
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.18, 0.22, 0.28, 24]} />
        <meshStandardMaterial color={config.skinColor} roughness={0.42} />
      </mesh>

      {/* Head Group */}
      <group position={[0, 0.78, 0]} rotation={[headNod, headYaw, headTilt]}>
        {/* Main Head Sphere */}
        <mesh castShadow>
          <sphereGeometry args={[0.66, 36, 36]} />
          <meshStandardMaterial color={config.skinColor} roughness={0.4} metalness={0.04} />
        </mesh>

        {/* Ears */}
        <mesh position={[-0.64, -0.02, 0]}>
          <sphereGeometry args={[0.13, 18, 18]} />
          <meshStandardMaterial color={config.skinColor} roughness={0.42} />
        </mesh>
        <mesh position={[0.64, -0.02, 0]}>
          <sphereGeometry args={[0.13, 18, 18]} />
          <meshStandardMaterial color={config.skinColor} roughness={0.42} />
        </mesh>

        {/* Sculpted Hair Cap + Side Tufts */}
        <mesh position={[0, 0.16, -0.06]} scale={[1.05, 0.96, 1.04]}>
          <sphereGeometry args={[0.66, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color={config.hairColor} roughness={0.55} />
        </mesh>
        <mesh position={[-0.36, 0.42, 0.28]} rotation={[0.2, 0.3, 0.4]}>
          <sphereGeometry args={[0.26, 20, 20]} />
          <meshStandardMaterial color={config.hairColor} roughness={0.55} />
        </mesh>
        <mesh position={[0.26, 0.46, 0.32]} rotation={[0.1, -0.2, -0.3]}>
          <sphereGeometry args={[0.22, 20, 20]} />
          <meshStandardMaterial color={config.hairColor} roughness={0.55} />
        </mesh>

        {/* Expressive Eyes with Glossy Specular Catchlights */}
        {[-0.22, 0.22].map((x, idx) => (
          <group key={idx} position={[x, 0.04, 0.58]} scale={[1, eyeScaleY, 1]}>
            <mesh>
              <sphereGeometry args={[0.11, 20, 20]} />
              <meshStandardMaterial color="#15121B" roughness={0.1} metalness={0.2} />
            </mesh>
            <mesh position={[0.035, 0.04, 0.085]}>
              <sphereGeometry args={[0.032, 12, 12]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>
          </group>
        ))}

        {/* Expressive Eyebrows */}
        <mesh position={[-0.22, browHeight, 0.58]} rotation={[0, 0, -browTilt]}>
          <boxGeometry args={[0.2, 0.045, 0.05]} />
          <meshStandardMaterial color={config.hairColor} roughness={0.5} />
        </mesh>
        <mesh position={[0.22, browHeight, 0.58]} rotation={[0, 0, browTilt]}>
          <boxGeometry args={[0.2, 0.045, 0.05]} />
          <meshStandardMaterial color={config.hairColor} roughness={0.5} />
        </mesh>

        {/* Subtle Cheek Blush */}
        <mesh position={[-0.34, -0.1, 0.54]}>
          <sphereGeometry args={[0.085, 14, 14]} />
          <meshStandardMaterial color="#F48A94" transparent opacity={0.42} roughness={0.7} />
        </mesh>
        <mesh position={[0.34, -0.1, 0.54]}>
          <sphereGeometry args={[0.085, 14, 14]} />
          <meshStandardMaterial color="#F48A94" transparent opacity={0.42} roughness={0.7} />
        </mesh>

        {/* Animated Lip-Sync Mouth */}
        <mesh position={[0, -0.22, 0.6]} scale={[mouthWidth, mouthOpen, 0.14]}>
          <sphereGeometry args={[0.5, 20, 20]} />
          <meshStandardMaterial color="#8A2438" roughness={0.35} />
        </mesh>

        {/* Optional Accessories */}
        {config.accessory === "glasses" ? (
          <group position={[0, 0.04, 0.65]}>
            <mesh position={[-0.22, 0, 0]}>
              <torusGeometry args={[0.16, 0.022, 12, 28]} />
              <meshStandardMaterial color="#18141F" roughness={0.25} metalness={0.55} />
            </mesh>
            <mesh position={[0.22, 0, 0]}>
              <torusGeometry args={[0.16, 0.022, 12, 28]} />
              <meshStandardMaterial color="#18141F" roughness={0.25} metalness={0.55} />
            </mesh>
            <mesh position={[0, 0.01, 0]}>
              <boxGeometry args={[0.14, 0.025, 0.025]} />
              <meshStandardMaterial color="#18141F" roughness={0.25} metalness={0.55} />
            </mesh>
          </group>
        ) : config.accessory === "cap" ? (
          <group position={[0, 0.42, 0.02]} rotation={[-0.12, 0, 0]}>
            <mesh>
              <sphereGeometry args={[0.66, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
              <meshStandardMaterial color={config.accentColor} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.02, 0.55]} rotation={[0.18, 0, 0]}>
              <boxGeometry args={[0.78, 0.06, 0.5]} />
              <meshStandardMaterial color={config.accentColor} roughness={0.4} />
            </mesh>
          </group>
        ) : config.accessory === "headphones" ? (
          <group>
            <mesh position={[0, 0.12, 0]}>
              <torusGeometry args={[0.72, 0.055, 14, 36, Math.PI]} />
              <meshStandardMaterial color={config.accentColor} roughness={0.25} metalness={0.4} />
            </mesh>
            <mesh position={[-0.72, 0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.2, 0.2, 0.14, 24]} />
              <meshStandardMaterial color="#18141F" roughness={0.3} />
            </mesh>
            <mesh position={[0.72, 0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.2, 0.2, 0.14, 24]} />
              <meshStandardMaterial color="#18141F" roughness={0.3} />
            </mesh>
          </group>
        ) : config.accessory === "crown" ? (
          <mesh position={[0, 0.78, 0]}>
            <cylinderGeometry args={[0.32, 0.24, 0.24, 6]} />
            <meshStandardMaterial color="#F5C451" roughness={0.22} metalness={0.72} />
          </mesh>
        ) : null}
      </group>
    </group>
  );
};
