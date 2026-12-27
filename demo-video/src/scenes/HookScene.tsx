import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { SceneShell } from "../components/SceneShell";
import { FONTS, PALETTE } from "../constants";
import { EASE_OUT_EXPO, springPop, useCompoundEntrance } from "../utils/animations";

export const HookScene: React.FC<{ durationSec: number }> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const title = useCompoundEntrance(frame, fps, 0.15, 36);
  const sub = useCompoundEntrance(frame, fps, 0.45, 24);
  const preview = useCompoundEntrance(frame, fps, 0.85, 50);

  const cards = [
    { label: "Basic OCR", note: "Reads raw numbers without context", color: "#64748B" },
    { label: "AI Chatbots", note: "Guess answers or invent scores", color: PALETTE.amber },
    { label: "GradeGuard AI", note: "Audits existing marks with proof", color: PALETTE.emerald },
  ];

  return (
    <SceneShell
      theme="dark"
      durationSec={durationSec}
      badge="BharatGen Patram Innovision 2026 · Track 1"
      caption="Every answer accounted for. Every mark traceable — zero AI grading."
    >
      <div style={{ display: "flex", height: "100%", padding: "105px 68px 95px", gap: 48, alignItems: "center" }}>
        {/* Left: Tension & Positioning */}
        <div style={{ flex: 1.05, display: "flex", flexDirection: "column", gap: 22 }}>
          <h1
            style={{
              fontFamily: FONTS.display,
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.08,
              color: PALETTE.textLight,
              margin: 0,
              opacity: title.opacity,
              transform: `translateY(${title.y}px) scale(${title.scale})`,
              filter: `blur(${title.blur}px)`,
            }}
          >
            One missed mark can change a{" "}
            <span style={{ color: PALETTE.cobaltLight }}>student&apos;s result.</span>
          </h1>

          <p
            style={{
              fontSize: 24,
              lineHeight: 1.45,
              color: PALETTE.textMutedLight,
              margin: 0,
              opacity: sub.opacity,
              transform: `translateY(${sub.y}px)`,
              filter: `blur(${sub.blur}px)`,
            }}
          >
            Manual totaling across booklets, cover sheets, and registers breaks easily.
            GradeGuard AI is an evidence-first auditor — never an AI grader.
          </p>

          {/* 3-card cascade */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
            {cards.map((c, i) => {
              const delay = 1.6 + i * 0.25;
              const op = interpolate(frame, [delay * fps, (delay + 0.4) * fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              const tx = interpolate(frame, [delay * fps, (delay + 0.45) * fps], [-36, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              const bl = interpolate(frame, [delay * fps, (delay + 0.4) * fps], [8, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: EASE_OUT_EXPO,
              });
              const pop = springPop(frame, fps, delay);
              return (
                <div
                  key={c.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "16px 22px",
                    borderRadius: 16,
                    backgroundColor: i === 2 ? "rgba(16, 185, 129, 0.14)" : "rgba(255, 255, 255, 0.05)",
                    border: `1px solid ${i === 2 ? "rgba(16,185,129,0.45)" : "rgba(255,255,255,0.1)"}`,
                    opacity: op,
                    transform: `translateX(${tx}px) scale(${0.94 + pop * 0.06})`,
                    filter: `blur(${bl}px)`,
                  }}
                >
                  <span style={{ fontWeight: 800, fontSize: 20, color: i === 2 ? "#6EE7B7" : "#F8FAFC" }}>
                    {c.label}
                  </span>
                  <span style={{ fontSize: 18, color: "#CBD5E1" }}>{c.note}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Early Hero Product Preview (<3s rule!) */}
        <div
          style={{
            flex: 0.95,
            opacity: preview.opacity,
            transform: `translateY(${preview.y}px) scale(${preview.scale}) perspective(1200px) rotateY(-4deg)`,
            filter: `blur(${preview.blur}px)`,
            borderRadius: 22,
            overflow: "hidden",
            border: "1px solid rgba(255,255,255,0.16)",
            boxShadow: "0 30px 90px rgba(0, 0, 0, 0.55)",
          }}
        >
          <Img src={staticFile("captures/ui_gg02_hero.png")} style={{ width: "100%", display: "block" }} />
        </div>
      </div>
    </SceneShell>
  );
};
