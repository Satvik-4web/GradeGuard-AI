import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { BrowserFrame } from "../components/BrowserFrame";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { springPop, useCompoundEntrance } from "../utils/animations";

export const BenchmarksScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = useCompoundEntrance(frame, fps, 0.1, 24);
  const showEngine = frame > 13 * fps;

  const stats = [
    { val: "13 / 15", label: "Live Patram 1.5 Runs", sub: "2 honest findings logged", color: PALETTE.emerald },
    { val: "24 / 24", label: "Deterministic Engine", sub: "0 false-clears (18 dev + 6 held-out)", color: PALETTE.cobaltLight },
    { val: "7 / 24", label: "Naive Flat Baseline", sub: "5 dangerous false-clears", color: PALETTE.crimson },
  ];

  return (
    <SceneShell
      theme="dark"
      durationSec={durationSec}
      badge="Measured Benchmark · Frozen Ground Truth"
      accentColor={PALETTE.emerald}
      caption="13/15 Live Patram 1.5 Playground runs + 24/24 deterministic engine (0 false-clears)."
    >
      <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: "96px 68px 104px", gap: 18 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 22,
            opacity: head.opacity,
            transform: `translateY(${head.y}px)`,
          }}
        >
          {stats.map((s, idx) => {
            const pop = springPop(frame, fps, 0.35 + idx * 0.25);
            return (
              <div
                key={s.label}
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.9)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 20,
                  padding: "20px 26px",
                  transform: `scale(${0.9 + pop * 0.1})`,
                }}
              >
                <div style={{ fontFamily: FONTS.mono, fontSize: 42, fontWeight: 800, color: s.color }}>{s.val}</div>
                <div style={{ fontSize: 19, fontWeight: 700, color: "#F8FAFC", marginTop: 4 }}>{s.label}</div>
                <div style={{ fontSize: 14, color: "#94A3B8", marginTop: 2 }}>{s.sub}</div>
              </div>
            );
          })}
        </div>

        <div style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center" }}>
          <BrowserFrame
            key={showEngine ? "eng" : "pat"}
            src={showEngine ? "captures/ui_benchmarks_engine.png" : "captures/ui_benchmarks_patram.png"}
            urlLabel={
              showEngine
                ? "http://127.0.0.1:8000 · Deterministic Engine (24/24) vs Baseline (7/24)"
                : "http://127.0.0.1:8000 · Live BharatGen Playground Patram 1.5 Results"
            }
            width={1480}
            zoomFrom={1.0}
            zoomTo={1.03}
            panY={[0, -25]}
            delaySec={0.25}
          />
        </div>
      </div>
    </SceneShell>
  );
};
