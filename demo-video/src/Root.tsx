import React from "react";
import { Composition } from "remotion";
import { VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from "./constants";
import { MainVideo, TOTAL_DURATION_SEC } from "./MainVideo";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="GradeGuardDemo"
      component={MainVideo}
      durationInFrames={Math.ceil(TOTAL_DURATION_SEC * VIDEO_FPS)}
      fps={VIDEO_FPS}
      width={VIDEO_WIDTH}
      height={VIDEO_HEIGHT}
    />
  );
};
