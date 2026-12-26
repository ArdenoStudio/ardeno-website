import { Composition } from "remotion";
import { ArdenoFilm } from "./ArdenoFilm";
import { ArdenoWebsiteDemo, VIDEO_DURATION_FRAMES, VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from "./ArdenoWebsiteDemo";
import { FPS, FRAMES, HEIGHT, WIDTH } from "./film/film";

export const RemotionRoot = () => {
  return (
    <>
      <Composition id="ArdenoFilm" component={ArdenoFilm} durationInFrames={FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} />
      <Composition
        id="ArdenoWebsiteDemo"
        component={ArdenoWebsiteDemo}
        durationInFrames={VIDEO_DURATION_FRAMES}
        fps={VIDEO_FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />
    </>
  );
};
