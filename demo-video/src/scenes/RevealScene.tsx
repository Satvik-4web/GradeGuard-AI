import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_OUT_EXPO, springPop, useCompoundEntrance } from "../utils/animations";

const STAGES = [
  {
    num: "01",
    title: "Exam Paperwork Intake",
    desc: "Question Paper, Evaluated Booklet, Cover Sheet & Marks Register",
    tag: "4 PDFs · Synthetic & Real",
    color: "#1E3A8A",
  },
  {
    num: "02",
    title: "Patram 1.5 Vision Reader",
    desc: "Reads messy red-ink marks, half-marks, ticks & blurred boxes",
    tag: "BharatGen Playground",
    color: "#2563EB",
  },
  {
    num: "03",
    title: "Deterministic Ledger Engine",
    desc: "Exact Decimal math, subpart dedup, bounds & prompt-injection guard",
    tag: "Zero Guessing",
    color: "#059669",
  },
  {
    num: "04",
    title: "Human Examiner Review",
    desc: "Side-by-side page evidence & clickable flags — human decides",
    tag: "Advisory Only",
    color: "#D97706",
  },
];

export const RevealScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = useCompoundEntrance(frame, fps, 0.1, 24);
  const lineProgress = interpolate(frame, [0.8 * fps, 3.2 * fps], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });

  return (
    <SceneShell
      theme="paper"
      durationSec={durationSec}
      badge="How GradeGuard AI Works"
      caption="Patram 1.5 reads the documents; our deterministic engine verifies every single mark."
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          height: "100%",
          padding: "95px 80px 100px",
          gap: 44,
        }}
      >
        <div
          style={{
            opacity: head.opacity,
            transform: `translateY(${head.y}px)`,
            filter: `blur(${head.blur}px)`,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 16,
              fontWeight: 700,
              color: PALETTE.cobalt,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
            }}
          >
            End-to-End Architecture
          </div>
          <h2
            style={{
              fontFamily: FONTS.display,
              fontSize: 56,
              fontWeight: 800,
              color: PALETTE.textDark,
              margin: "8px 0 0",
            }}
          >
            Vision AI meets deterministic verification.
          </h2>
        </div>

        {/* Pipeline connector + 4 horizontal stage cards */}
        <div style={{ position: "relative" }}>
          <div
            style={{
              position: "absolute",
              top: 60,
              left: 40,
              height: 4,
              width: `${lineProgress * 0.92}%`,
              background: "linear-gradient(90deg, #1E3A8A, #2563EB, #10B981, #F59E0B)",
              borderRadius: 4,
            }}
          />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 26, position: "relative" }}>
            {STAGES.map((st, idx) => {
              const delay = 0.6 + idx * 0.35;
              const pop = springPop(frame, fps, delay, { damping: 14, stiffness: 190 });
              const op = interpolate(frame, [delay * fps, (delay + 0.45) * fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              const bl = interpolate(frame, [delay * fps, (delay + 0.45) * fps], [10, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              return (
                <div
                  key={st.num}
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderRadius: 24,
                    padding: "30px 26px",
                    border: "1px solid rgba(15, 23, 42, 0.08)",
                    boxShadow: "0 18px 40px -14px rgba(15, 23, 42, 0.10)",
                    opacity: op,
                    transform: `scale(${0.88 + pop * 0.12}) translateY(${(1 - pop) * 28}px)`,
                    filter: `blur(${bl}px)`,
                  }}
                >
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 16,
                      backgroundColor: st.color,
                      color: "#FFFFFF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: FONTS.mono,
                      fontWeight: 800,
                      fontSize: 20,
                    }}
                  >
                    {st.num}
                  </div>
                  <h3 style={{ fontSize: 24, fontWeight: 800, color: PALETTE.textDark, margin: "22px 0 10px" }}>
                    {st.title}
                  </h3>
                  <p style={{ fontSize: 18, lineHeight: 1.5, color: PALETTE.textMutedDark, margin: 0 }}>
                    {st.desc}
                  </p>
                  <div
                    style={{
                      marginTop: 22,
                      display: "inline-block",
                      padding: "6px 12px",
                      borderRadius: 999,
                      backgroundColor: "#F1F5F9",
                      fontFamily: FONTS.mono,
                      fontSize: 13,
                      fontWeight: 700,
                      color: st.color,
                    }}
                  >
                    {st.tag}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </SceneShell>
  );
};
