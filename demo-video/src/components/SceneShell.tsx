import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { FONTS, PALETTE } from "../constants";
import { EASE_SMOOTH, useCompoundExit } from "../utils/animations";

interface SceneShellProps {
  theme?: "dark" | "paper";
  durationSec: number;
  caption?: string;
  badge?: string;
  accentColor?: string;
  children: React.ReactNode;
}

const PARTICLES = Array.from({ length: 16 }, (_, i) => ({
  id: i,
  x: ((i * 137) % 92) + 4,
  y: ((i * 89) % 86) + 7,
  size: 3 + (i % 4) * 2,
  speed: 0.4 + (i % 5) * 0.15,
}));

export const SceneShell: React.FC<SceneShellProps> = ({
  theme = "dark",
  durationSec,
  caption,
  badge,
  accentColor = PALETTE.cobalt,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const exit = useCompoundExit(frame, fps, durationSec);

  const isDark = theme === "dark";
  const orbX = 50 + Math.sin(t * 0.55) * 14;
  const orbY = 32 + Math.cos(t * 0.4) * 10;
  const sweepX = interpolate(frame, [0.4 * fps, 1.8 * fps], [-400, 2300], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_SMOOTH,
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: isDark ? PALETTE.bgDark : PALETTE.bgPaper,
        fontFamily: FONTS.body,
        opacity: exit.opacity,
        transform: `scale(${exit.scale})`,
        overflow: "hidden",
      }}
    >
      {/* Layer 1: Animated ambient radial light */}
      <AbsoluteFill
        style={{
          background: isDark
            ? `radial-gradient(circle at ${orbX}% ${orbY}%, rgba(37, 99, 235, 0.24), transparent 55%), radial-gradient(circle at ${100 - orbX}% 82%, rgba(16, 185, 129, 0.10), transparent 50%)`
            : `radial-gradient(circle at ${orbX}% ${orbY}%, rgba(37, 99, 235, 0.10), transparent 58%), radial-gradient(circle at 80% 85%, rgba(16, 185, 129, 0.08), transparent 45%)`,
        }}
      />

      {/* Layer 2: Precision structural grid */}
      <AbsoluteFill
        style={{
          backgroundImage: isDark
            ? "linear-gradient(to right, rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.06) 1px, transparent 1px)"
            : "linear-gradient(to right, rgba(15,23,42,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.045) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      {/* Layer 3: Drifting ambient particles */}
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        {PARTICLES.map((pt) => {
          const py = (pt.y - t * pt.speed * 4 + 100) % 100;
          const px = pt.x + Math.sin(t * 0.7 + pt.id) * 1.4;
          return (
            <div
              key={pt.id}
              style={{
                position: "absolute",
                left: `${px}%`,
                top: `${py}%`,
                width: pt.size,
                height: pt.size,
                borderRadius: "999px",
                backgroundColor: accentColor,
                opacity: isDark ? 0.16 : 0.12,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* Layer 4: Subtle diagonal light sweep */}
      <div
        style={{
          position: "absolute",
          top: -200,
          left: sweepX,
          width: 240,
          height: 1500,
          transform: "rotate(20deg)",
          background: isDark
            ? "linear-gradient(90deg, transparent, rgba(255,255,255,0.05), transparent)"
            : "linear-gradient(90deg, transparent, rgba(37,99,235,0.05), transparent)",
          pointerEvents: "none",
        }}
      />

      {/* Layer 5: Scene content */}
      <AbsoluteFill style={{ zIndex: 10 }}>{children}</AbsoluteFill>

      {/* Layer 6: Top-left persistent product badge + bottom burned-in caption for muted playback */}
      {badge && (
        <div
          style={{
            position: "absolute",
            top: 40,
            left: 56,
            zIndex: 20,
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 18px",
            borderRadius: 999,
            backgroundColor: isDark ? "rgba(15, 23, 42, 0.85)" : "rgba(255, 255, 255, 0.92)",
            border: isDark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(15,23,42,0.1)",
            color: isDark ? "#E2E8F0" : "#0F172A",
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: "0.02em",
            boxShadow: "0 8px 24px rgba(0,0,0,0.14)",
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: "999px",
              backgroundColor: accentColor,
            }}
          />
          {badge}
        </div>
      )}

      {caption && (
        <div
          style={{
            position: "absolute",
            bottom: 34,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 25,
            maxWidth: 1420,
            padding: "12px 26px",
            borderRadius: 16,
            backgroundColor: "rgba(7, 13, 26, 0.88)",
            border: "1px solid rgba(255, 255, 255, 0.14)",
            color: "#F8FAFC",
            fontSize: 22,
            fontWeight: 600,
            textAlign: "center",
            boxShadow: "0 12px 32px rgba(0,0,0,0.3)",
          }}
        >
          {caption}
        </div>
      )}
    </AbsoluteFill>
  );
};
