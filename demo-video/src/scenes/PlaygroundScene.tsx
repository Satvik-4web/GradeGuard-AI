import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BrowserFrame } from "../components/BrowserFrame";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_OUT_EXPO, useCompoundEntrance } from "../utils/animations";

export const PlaygroundScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = useCompoundEntrance(frame, fps, 0.1, 24);
  const showRun = frame > 7.5 * fps;

  const chips = [
    "No-code workflow ID: 7i6cb23",
    "Parallel 3-page Patram 1.5 Extract blocks",
    "Free deterministic Check formulas + Review gate",
  ];

  return (
    <SceneShell
      theme="dark"
      durationSec={durationSec}
      badge="Live BharatGen Playground · Patram 1.5"
      caption="Built natively inside BharatGen Playground — outside the 18 ready-made templates."
    >
      <div style={{ display: "flex", height: "100%", padding: "95px 60px 92px", gap: 40, alignItems: "center" }}>
        <div style={{ width: 470, display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              opacity: head.opacity,
              transform: `translateY(${head.y}px)`,
              filter: `blur(${head.blur}px)`,
            }}
          >
            <div style={{ fontFamily: FONTS.mono, fontSize: 15, fontWeight: 700, color: PALETTE.cobaltLight }}>
              REAL PLAYGROUND EXECUTION
            </div>
            <h2 style={{ fontFamily: FONTS.display, fontSize: 44, fontWeight: 800, color: "#FFFFFF", margin: "10px 0" }}>
              {showRun ? "GG02 Run: +2 Flagged Live" : "Custom No-Code Pipeline"}
            </h2>
            <p style={{ fontSize: 19, lineHeight: 1.5, color: PALETTE.textMutedLight, margin: 0 }}>
              {showRun
                ? "Patram 1.5 extracted 8, 7, 6.5, 9, and 4.5 (sum 35) vs cover 33 and routed straight to Examiner Review."
                : "Three parallel Document inputs feed Patram 1.5 Extract blocks, deterministic Check formulas, and a human Review gate."}
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 10 }}>
            {chips.map((txt, i) => {
              const d = 0.7 + i * 0.22;
              const op = interpolate(frame, [d * fps, (d + 0.4) * fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              const tx = interpolate(frame, [d * fps, (d + 0.4) * fps], [-24, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              return (
                <div
                  key={txt}
                  style={{
                    padding: "13px 16px",
                    borderRadius: 12,
                    backgroundColor: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    color: "#E2E8F0",
                    fontSize: 16,
                    fontWeight: 600,
                    opacity: op,
                    transform: `translateX(${tx}px)`,
                  }}
                >
                  {txt}
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", justifyContent: "center" }}>
          <BrowserFrame
            key={showRun ? "run" : "studio"}
            src={showRun ? "captures/playground_gg02_run.png" : "captures/playground_studio.png"}
            urlLabel="https://playground.bharatgen.com/vision/studio/build"
            width={1260}
            zoomFrom={1.0}
            zoomTo={1.04}
            panY={[0, -24]}
            delaySec={0.2}
          />
        </div>
      </div>
    </SceneShell>
  );
};
