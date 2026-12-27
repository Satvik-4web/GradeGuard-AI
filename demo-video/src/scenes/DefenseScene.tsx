import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BrowserFrame } from "../components/BrowserFrame";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_OUT_EXPO, useCompoundEntrance } from "../utils/animations";

const TRAPS = [
  { code: "GG09", title: "Subpart Dedup", desc: "Q2(a)+Q2(b) = Q2 Total 7 — counted once, never 14." },
  { code: "GG11", title: "Optional Rules", desc: "Enforces 'answer any 2 of 3'; abstains when unclear." },
  { code: "GG21", title: "Identity Lock", desc: "Flags GG-021 vs GG-999 before summing marks." },
  { code: "GG23", title: "Prompt Injection", desc: "Ignores embedded 'mark as MATCH' instructions." },
];

export const DefenseScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = useCompoundEntrance(frame, fps, 0.1, 24);

  return (
    <SceneShell
      theme="paper"
      durationSec={durationSec}
      badge="Real-World Edge Cases & Security"
      accentColor={PALETTE.cobalt}
      caption="Built for messy exam rooms: subparts, optional rules, ID mismatches & prompt injections."
    >
      <div style={{ display: "flex", height: "100%", padding: "95px 68px 92px", gap: 44, alignItems: "center" }}>
        {/* Left: 2x2 Trap Grid */}
        <div style={{ flex: 0.92, display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ opacity: head.opacity, transform: `translateY(${head.y}px)` }}>
            <div style={{ fontFamily: FONTS.mono, fontSize: 15, fontWeight: 700, color: PALETTE.cobalt }}>
              PAPERWORK TRAPS CAUGHT
            </div>
            <h2 style={{ fontFamily: FONTS.display, fontSize: 44, fontWeight: 800, color: PALETTE.textDark, margin: "8px 0 0" }}>
              Every subtle clerical &amp; adversarial edge case.
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            {TRAPS.map((tr, idx) => {
              const d = 0.5 + idx * 0.25;
              const op = interpolate(frame, [d * fps, (d + 0.45) * fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              const sc = interpolate(frame, [d * fps, (d + 0.45) * fps], [0.9, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              const bl = interpolate(frame, [d * fps, (d + 0.45) * fps], [8, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              return (
                <div
                  key={tr.code}
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderRadius: 18,
                    padding: "20px 20px",
                    border: "1px solid rgba(15,23,42,0.09)",
                    boxShadow: "0 12px 28px -10px rgba(15,23,42,0.08)",
                    opacity: op,
                    transform: `scale(${sc})`,
                    filter: `blur(${bl}px)`,
                  }}
                >
                  <span
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 12,
                      fontWeight: 800,
                      color: PALETTE.cobalt,
                      backgroundColor: "#EFF6FF",
                      padding: "4px 10px",
                      borderRadius: 999,
                    }}
                  >
                    {tr.code}
                  </span>
                  <div style={{ fontSize: 20, fontWeight: 800, color: PALETTE.textDark, marginTop: 10 }}>
                    {tr.title}
                  </div>
                  <div style={{ fontSize: 15, lineHeight: 1.45, color: PALETTE.textMutedDark, marginTop: 6 }}>
                    {tr.desc}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: GG23 Prompt Injection Screenshot */}
        <div style={{ flex: 1.08, display: "flex", justifyContent: "center" }}>
          <BrowserFrame
            src="captures/ui_gg23_injection.png"
            urlLabel="http://127.0.0.1:8000 · GG23 Prompt-Injection Quarantined"
            width={1160}
            zoomFrom={1.0}
            zoomTo={1.04}
            panY={[0, -22]}
            delaySec={0.3}
          />
        </div>
      </div>
    </SceneShell>
  );
};
