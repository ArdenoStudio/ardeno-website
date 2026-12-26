import { Composition } from "remotion";
import { ArdenoFilm } from "./ArdenoFilm";
import { ArdenoWebsiteDemo, VIDEO_DURATION_FRAMES, VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from "./ArdenoWebsiteDemo";
import { FPS, FRAMES, HEIGHT, WIDTH } from "./film/film";
import * as koLanka from "./ko-lanka/film";
import { KoLankaFilm } from "./KoLankaFilm";

export const RemotionRoot = () => {
  return (
    <>
      <Composition id="ArdenoFilm" component={ArdenoFilm} durationInFrames={FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} />
      <Composition id="KoLankaFilm" component={KoLankaFilm} durationInFrames={koLanka.FRAMES} fps={koLanka.FPS} width={koLanka.WIDTH} height={koLanka.HEIGHT} />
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
