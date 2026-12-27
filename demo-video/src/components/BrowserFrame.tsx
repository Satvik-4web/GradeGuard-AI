import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONTS } from "../constants";
import { EASE_OUT_EXPO } from "../utils/animations";

interface BrowserFrameProps {
  src: string;
  urlLabel: string;
  width?: number;
  zoomFrom?: number;
  zoomTo?: number;
  panY?: [number, number];
  delaySec?: number;
}

export const BrowserFrame: React.FC<BrowserFrameProps> = ({
  src,
  urlLabel,
  width = 1320,
  zoomFrom = 1.0,
  zoomTo = 1.05,
  panY = [0, -18],
  delaySec = 0.25,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const enterOpacity = interpolate(frame, [delaySec * fps, (delaySec + 0.45) * fps], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });
  const enterY = interpolate(frame, [delaySec * fps, (delaySec + 0.55) * fps], [36, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });
  const enterBlur = interpolate(frame, [delaySec * fps, (delaySec + 0.45) * fps], [8, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });

  const kenScale = interpolate(frame, [0, durationInFrames], [zoomFrom, zoomTo], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const kenY = interpolate(frame, [0, durationInFrames], panY, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        width,
        borderRadius: 20,
        overflow: "hidden",
        backgroundColor: "#FFFFFF",
        border: "1px solid rgba(15, 23, 42, 0.14)",
        boxShadow: "0 32px 80px -16px rgba(2, 6, 23, 0.45), 0 0 0 1px rgba(255,255,255,0.08)",
        opacity: enterOpacity,
        transform: `translateY(${enterY}px)`,
      }}
    >
      {/* Window chrome */}
      <div
        style={{
          height: 40,
          backgroundColor: "#0F172A",
          display: "flex",
          alignItems: "center",
          padding: "0 16px",
          gap: 8,
        }}
      >
        <span style={{ width: 11, height: 11, borderRadius: "50%", backgroundColor: "#EF4444" }} />
        <span style={{ width: 11, height: 11, borderRadius: "50%", backgroundColor: "#F59E0B" }} />
        <span style={{ width: 11, height: 11, borderRadius: "50%", backgroundColor: "#10B981" }} />
        <div
          style={{
            marginLeft: 14,
            padding: "4px 14px",
            borderRadius: 8,
            backgroundColor: "rgba(255,255,255,0.08)",
            color: "#CBD5E1",
            fontFamily: FONTS.mono,
            fontSize: 13,
          }}
        >
          {urlLabel}
        </div>
      </div>

      {/* Captured real UI */}
      <div style={{ overflow: "hidden", maxHeight: 650, backgroundColor: "#F8FAFC" }}>
        <Img
          src={staticFile(src)}
          style={{
            width: "100%",
            display: "block",
            transform: `scale(${kenScale}) translateY(${kenY}px)`,
            transformOrigin: "top center",
          }}
        />
      </div>
    </div>
  );
};
