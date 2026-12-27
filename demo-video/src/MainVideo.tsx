import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import manifest from "../public/audio/manifest.json";
import { AbstentionScene } from "./scenes/AbstentionScene";
import { BenchmarksScene } from "./scenes/BenchmarksScene";
import { CloseScene } from "./scenes/CloseScene";
import { DefenseScene } from "./scenes/DefenseScene";
import { HookScene } from "./scenes/HookScene";
import { MismatchScene } from "./scenes/MismatchScene";
import { PlaygroundScene } from "./scenes/PlaygroundScene";
import { RevealScene } from "./scenes/RevealScene";
import { TryLiveScene } from "./scenes/TryLiveScene";

const SCENE_ORDER = [
  { id: "hook", Comp: HookScene },
  { id: "reveal", Comp: RevealScene },
  { id: "playground", Comp: PlaygroundScene },
  { id: "mismatch", Comp: MismatchScene },
  { id: "abstention", Comp: AbstentionScene },
  { id: "defense", Comp: DefenseScene },
  { id: "benchmarks", Comp: BenchmarksScene },
  { id: "trylive", Comp: TryLiveScene },
  { id: "close", Comp: CloseScene },
] as const;

type ManifestEntry = {
  file: string;
  sceneDurationSec: number;
};

export const TIMELINE = (() => {
  const m = manifest as Record<string, ManifestEntry>;
  let cursor = 0;
  return SCENE_ORDER.map(({ id, Comp }) => {
    const dur = m[id].sceneDurationSec;
    const item = { id, Comp, startSec: cursor, durationSec: dur, audioFile: m[id].file };
    cursor += dur;
    return item;
  });
})();

export const TOTAL_DURATION_SEC = TIMELINE.reduce((acc, s) => acc + s.durationSec, 0);

export const MainVideo: React.FC = () => {
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: "#070D1A" }}>
      {TIMELINE.map(({ id, Comp, startSec, durationSec, audioFile }) => {
        const fromFrame = Math.round(startSec * fps);
        const durFrames = Math.round(durationSec * fps);
        return (
          <Sequence key={id} from={fromFrame} durationInFrames={durFrames} premountFor={fps}>
            <Comp durationSec={durationSec} />
            <Sequence from={Math.round(0.35 * fps)}>
              <Audio src={staticFile(audioFile)} />
            </Sequence>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
