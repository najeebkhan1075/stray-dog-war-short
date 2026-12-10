import React from "react";
import { Composition } from "remotion";
import { StrayDogShort, STRAYDOG_FRAMES } from "./videos/straydog/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="StrayDogShort" component={StrayDogShort} durationInFrames={STRAYDOG_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
