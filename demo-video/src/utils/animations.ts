import { Easing, interpolate, spring } from "remotion";

export const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_SMOOTH = Easing.bezier(0.25, 0.1, 0.25, 1);
export const EASE_DRAMATIC = Easing.bezier(0.7, 0, 0.3, 1);

export function fadeIn(frame: number, fps: number, delaySec = 0, durationSec = 0.45): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });
}

export function slideIn(
  frame: number,
  fps: number,
  delaySec = 0,
  from = 40,
  durationSec = 0.5
): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [from, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });
}

export function scaleIn(
  frame: number,
  fps: number,
  delaySec = 0,
  from = 0.92,
  to = 1,
  durationSec = 0.55
): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [from, to], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });
}

export function blurIn(
  frame: number,
  fps: number,
  delaySec = 0,
  durationSec = 0.45,
  fromBlur = 10
): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [fromBlur, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT_EXPO,
  });
}

export function springPop(
  frame: number,
  fps: number,
  delaySec = 0,
  config?: { damping?: number; stiffness?: number; mass?: number }
): number {
  const delayFrames = Math.round(delaySec * fps);
  if (frame < delayFrames) return 0;
  return spring({
    frame: frame - delayFrames,
    fps,
    config: {
      damping: config?.damping ?? 14,
      stiffness: config?.stiffness ?? 220,
      mass: config?.mass ?? 0.65,
    },
  });
}

export function useCompoundEntrance(
  frame: number,
  fps: number,
  delaySec = 0,
  fromY = 28
) {
  return {
    opacity: fadeIn(frame, fps, delaySec, 0.48),
    y: slideIn(frame, fps, delaySec, fromY, 0.55),
    scale: scaleIn(frame, fps, delaySec, 0.95, 1, 0.55),
    blur: blurIn(frame, fps, delaySec, 0.45, 8),
  };
}

export function useCompoundExit(frame: number, fps: number, durationSec: number) {
  const start = Math.max(0, (durationSec - 0.38) * fps);
  const end = durationSec * fps;
  return {
    opacity: interpolate(frame, [start, end], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_SMOOTH,
    }),
    scale: interpolate(frame, [start, end], [1, 0.96], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_SMOOTH,
    }),
    blur: interpolate(frame, [start, end], [0, 8], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_SMOOTH,
    }),
  };
}
