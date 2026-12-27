import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BrowserFrame } from "../components/BrowserFrame";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_OUT_EXPO, springPop, useCompoundEntrance } from "../utils/animations";

export const MismatchScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = useCompoundEntrance(frame, fps, 0.1, 24);
  const showCompare = frame > 11.5 * fps;

  const terms = ["8", "7", "6.5", "9", "4.5"];
  const eqOp = interpolate(frame, [2.2 * fps, 2.7 * fps], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });

  return (
    <SceneShell
      theme="paper"
      durationSec={durationSec}
      badge="Case GG02 · Arithmetic Mismatch (+2 Marks)"
      accentColor={PALETTE.crimson}
      caption="8 + 7 + 6.5 + 9 + 4.5 = 35 vs Cover 33 — click any bar to inspect the source page."
    >
      <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: "98px 70px 104px", gap: 18 }}>
        {/* Top bar: Equation + Conflict pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: head.opacity,
            transform: `translateY(${head.y}px)`,
            filter: `blur(${head.blur}px)`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {terms.map((val, i) => {
              const pop = springPop(frame, fps, 0.5 + i * 0.22);
              return (
                <React.Fragment key={i}>
                  <div
                    style={{
                      padding: "10px 18px",
                      borderRadius: 14,
                      backgroundColor: "#FFFFFF",
                      border: "1px solid rgba(15,23,42,0.12)",
                      fontFamily: FONTS.mono,
                      fontWeight: 800,
                      fontSize: 28,
                      color: PALETTE.cobaltDeep,
                      transform: `scale(${0.8 + pop * 0.2})`,
                      boxShadow: "0 8px 20px -8px rgba(15,23,42,0.15)",
                    }}
                  >
                    {val}
                  </div>
                  {i < terms.length - 1 && (
                    <span style={{ fontFamily: FONTS.mono, fontSize: 26, fontWeight: 700, color: "#64748B" }}>+</span>
                  )}
                </React.Fragment>
              );
            })}
            <span style={{ fontFamily: FONTS.mono, fontSize: 28, fontWeight: 800, color: "#64748B", opacity: eqOp }}>
              =
            </span>
            <div
              style={{
                padding: "10px 22px",
                borderRadius: 14,
                backgroundColor: PALETTE.cobaltDeep,
                color: "#FFFFFF",
                fontFamily: FONTS.mono,
                fontWeight: 800,
                fontSize: 30,
                opacity: eqOp,
              }}
            >
              35
            </div>
          </div>

          <div
            style={{
              padding: "12px 24px",
              borderRadius: 16,
              backgroundColor: "#FEF2F2",
              border: "2px solid #FCA5A5",
              color: "#B91C1C",
              fontFamily: FONTS.mono,
              fontWeight: 800,
              fontSize: 22,
              opacity: eqOp,
            }}
          >
            Cover: 33 (Δ +2 Marks)
          </div>
        </div>

        {/* Live Product UI */}
        <div style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center" }}>
          <BrowserFrame
            key={showCompare ? "cmp" : "hero"}
            src={showCompare ? "captures/ui_gg02_compare.png" : "captures/ui_gg02_hero.png"}
            urlLabel={
              showCompare
                ? "http://127.0.0.1:8000 · Side-by-Side Booklet vs Cover Compare"
                : "http://127.0.0.1:8000 · GradeGuard Check Exam (GG02)"
            }
            width={1500}
            zoomFrom={1.0}
            zoomTo={1.03}
            panY={showCompare ? [0, -10] : [0, -40]}
            delaySec={0.3}
          />
        </div>
      </div>
    </SceneShell>
  );
};
