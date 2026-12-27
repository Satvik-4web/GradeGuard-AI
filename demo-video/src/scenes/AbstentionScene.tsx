import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BrowserFrame } from "../components/BrowserFrame";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_OUT_EXPO, useCompoundEntrance } from "../utils/animations";

export const AbstentionScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = useCompoundEntrance(frame, fps, 0.1, 28);
  const showApp = frame > 7.5 * fps;

  const badgePulse = 1 + Math.sin((frame / fps) * 3.2) * 0.03;

  return (
    <SceneShell
      theme="dark"
      durationSec={durationSec}
      badge="Case GG15 · Honest Abstention Gate"
      accentColor={PALETTE.amber}
      caption="Blurred Q3 mark? Patram flags 'BLURRED / ILLEGIBLE' — GradeGuard pauses at 28.5*."
    >
      <div style={{ display: "flex", height: "100%", padding: "95px 64px 92px", gap: 44, alignItems: "center" }}>
        <div style={{ flex: 1.15, display: "flex", justifyContent: "center" }}>
          <BrowserFrame
            key={showApp ? "ui15" : "pg15"}
            src={showApp ? "captures/ui_gg15_blur.png" : "captures/playground_gg15_blur.png"}
            urlLabel={
              showApp
                ? "http://127.0.0.1:8000 · GG15 Paused at Partial Sum 28.5*"
                : "Patram 1.5 Output · Q3: null (BLURRED / ILLEGIBLE)"
            }
            width={1180}
            zoomFrom={1.0}
            zoomTo={1.04}
            panY={[0, -24]}
            delaySec={0.2}
          />
        </div>

        <div style={{ flex: 0.85, display: "flex", flexDirection: "column", gap: 22 }}>
          <div
            style={{
              opacity: head.opacity,
              transform: `translateY(${head.y}px)`,
              filter: `blur(${head.blur}px)`,
            }}
          >
            <div style={{ fontFamily: FONTS.mono, fontSize: 15, fontWeight: 700, color: PALETTE.amber }}>
              REFUSAL TO HALLUCINATE
            </div>
            <h2 style={{ fontFamily: FONTS.display, fontSize: 48, fontWeight: 800, color: "#FFFFFF", margin: "10px 0" }}>
              When a mark is blurred, we never guess.
            </h2>
            <p style={{ fontSize: 20, lineHeight: 1.5, color: PALETTE.textMutedLight, margin: 0 }}>
              Normal AI pipelines guess a digit or treat missing scores as zero. GradeGuard withholds the final
              total and points the examiner straight to Page 4.
            </p>
          </div>

          <div
            style={{
              padding: "22px 26px",
              borderRadius: 20,
              backgroundColor: "rgba(245, 158, 11, 0.14)",
              border: "1px solid rgba(245, 158, 11, 0.45)",
              transform: `scale(${badgePulse})`,
              opacity: interpolate(frame, [0.9 * fps, 1.4 * fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              }),
            }}
          >
            <div style={{ fontFamily: FONTS.mono, fontSize: 14, fontWeight: 700, color: "#FCD34D" }}>
              PARTIAL CONFIRMED SUM
            </div>
            <div style={{ fontFamily: FONTS.mono, fontSize: 46, fontWeight: 800, color: "#FFFFFF", marginTop: 4 }}>
              28.5* <span style={{ fontSize: 20, color: "#FDE68A" }}>/ 50 (Paused)</span>
            </div>
          </div>
        </div>
      </div>
    </SceneShell>
  );
};
