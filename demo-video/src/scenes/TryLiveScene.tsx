import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BrowserFrame } from "../components/BrowserFrame";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_OUT_EXPO, useCompoundEntrance } from "../utils/animations";

export const TryLiveScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = useCompoundEntrance(frame, fps, 0.1, 24);

  const pills = ["Real PDF Upload", "Patram JSON Bridge", "PDF · CSV · JSON Export", "Docker & Single-Origin"];

  return (
    <SceneShell
      theme="paper"
      durationSec={durationSec}
      badge="Shippable Product · Try Live"
      accentColor={PALETTE.emerald}
      caption="Drop your own exam PDFs or Patram JSON exports — get verified audit reports in seconds."
    >
      <div style={{ display: "flex", height: "100%", padding: "95px 68px 92px", gap: 44, alignItems: "center" }}>
        <div style={{ width: 470, display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ opacity: head.opacity, transform: `translateY(${head.y}px)` }}>
            <div style={{ fontFamily: FONTS.mono, fontSize: 15, fontWeight: 700, color: "#059669" }}>
              PRODUCTION READY
            </div>
            <h2 style={{ fontFamily: FONTS.display, fontSize: 46, fontWeight: 800, color: PALETTE.textDark, margin: "10px 0" }}>
              Not just a prototype. Upload real PDFs live.
            </h2>
            <p style={{ fontSize: 19, lineHeight: 1.5, color: PALETTE.textMutedDark, margin: 0 }}>
              Upload exam PDFs or import BharatGen Playground JSONs directly into our FastAPI + React app,
              then export printable audit sheets.
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {pills.map((p, idx) => {
              const op = interpolate(frame, [(0.6 + idx * 0.2) * fps, (1.0 + idx * 0.2) * fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              return (
                <span
                  key={p}
                  style={{
                    padding: "10px 16px",
                    borderRadius: 12,
                    backgroundColor: "#FFFFFF",
                    border: "1px solid rgba(15,23,42,0.1)",
                    fontSize: 15,
                    fontWeight: 700,
                    color: PALETTE.textDark,
                    opacity: op,
                    boxShadow: "0 6px 16px -6px rgba(15,23,42,0.1)",
                  }}
                >
                  {p}
                </span>
              );
            })}
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", justifyContent: "center" }}>
          <BrowserFrame
            src="captures/ui_trylive_upload.png"
            urlLabel="http://127.0.0.1:8000 · Live PDF Audit (02_arithmetic_mismatch.pdf)"
            width={1220}
            zoomFrom={1.0}
            zoomTo={1.04}
            panY={[0, -35]}
            delaySec={0.2}
          />
        </div>
      </div>
    </SceneShell>
  );
};
