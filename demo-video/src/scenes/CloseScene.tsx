import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_DRAMATIC, springPop, useCompoundEntrance } from "../utils/animations";

export const CloseScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoPop = springPop(frame, fps, 0.15, { damping: 14, stiffness: 180 });
  const title = useCompoundEntrance(frame, fps, 0.35, 30);
  const sub = useCompoundEntrance(frame, fps, 0.65, 22);
  const ringScale = interpolate(frame, [0.2 * fps, 2.2 * fps], [0.5, 2.4], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_DRAMATIC,
  });
  const ringOp = interpolate(frame, [0.2 * fps, 2.2 * fps], [0.45, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <SceneShell theme="dark" durationSec={durationSec} accentColor={PALETTE.emerald}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          textAlign: "center",
          padding: 80,
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 320,
            height: 320,
            borderRadius: "50%",
            border: "2px solid rgba(37, 99, 235, 0.7)",
            transform: `scale(${ringScale})`,
            opacity: ringOp,
          }}
        />

        <div
          style={{
            width: 96,
            height: 96,
            borderRadius: 26,
            background: "linear-gradient(135deg, #2563EB, #059669)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: FONTS.mono,
            fontSize: 38,
            fontWeight: 800,
            color: "#FFFFFF",
            transform: `scale(${logoPop})`,
            boxShadow: "0 20px 60px rgba(37, 99, 235, 0.45)",
          }}
        >
          GG
        </div>

        <h1
          style={{
            fontFamily: FONTS.display,
            fontSize: 78,
            fontWeight: 800,
            color: "#FFFFFF",
            margin: "28px 0 12px",
            opacity: title.opacity,
            transform: `translateY(${title.y}px)`,
            filter: `blur(${title.blur}px)`,
          }}
        >
          GradeGuard AI
        </h1>

        <p
          style={{
            fontSize: 32,
            fontWeight: 600,
            color: "#93C5FD",
            margin: 0,
            opacity: sub.opacity,
            transform: `translateY(${sub.y}px)`,
            filter: `blur(${sub.blur}px)`,
          }}
        >
          Every answer accounted for. Every mark traceable.
        </p>

        <div
          style={{
            marginTop: 42,
            padding: "14px 28px",
            borderRadius: 999,
            backgroundColor: "rgba(255,255,255,0.08)",
            border: "1px solid rgba(255,255,255,0.16)",
            color: "#E2E8F0",
            fontSize: 20,
            fontWeight: 600,
            opacity: sub.opacity,
          }}
        >
          BharatGen Patram Innovision 2026 · Track 1 · Human Examiners Stay in Control
        </div>
      </div>
    </SceneShell>
  );
};
