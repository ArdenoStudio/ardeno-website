import { Composition } from "remotion";
import { ArdenoFilm } from "./ArdenoFilm";
import { ArdenoWebsiteDemo, VIDEO_DURATION_FRAMES, VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from "./ArdenoWebsiteDemo";
import { FPS, FRAMES, HEIGHT, WIDTH } from "./film/film";
import * as koLanka from "./ko-lanka/film";
import { KoLankaFilm } from "./KoLankaFilm";
import * as leoClub from "./leo-club/film";
import { LeoClubFilm } from "./LeoClubFilm";
import * as leoHunt from "./leo-hunt/film";
import { LeoHuntFilm } from "./LeoHuntFilm";
import * as leoLaunch from "./leo-launch/film";
import { LeoLaunchFilm } from "./LeoLaunchFilm";

export const RemotionRoot = () => {
  return (
    <>
      <Composition id="ArdenoFilm" component={ArdenoFilm} durationInFrames={FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} />
      <Composition id="KoLankaFilm" component={KoLankaFilm} durationInFrames={koLanka.FRAMES} fps={koLanka.FPS} width={koLanka.WIDTH} height={koLanka.HEIGHT} />
      <Composition id="LeoClubFilm" component={LeoClubFilm} durationInFrames={leoClub.FRAMES} fps={leoClub.FPS} width={leoClub.WIDTH} height={leoClub.HEIGHT} />
      <Composition id="LeoLaunchFilm" component={LeoLaunchFilm} durationInFrames={leoLaunch.FRAMES} fps={leoLaunch.FPS} width={leoLaunch.WIDTH} height={leoLaunch.HEIGHT} />
      <Composition id="LeoHuntFilm" component={LeoHuntFilm} durationInFrames={leoHunt.FRAMES} fps={leoHunt.FPS} width={leoHunt.WIDTH} height={leoHunt.HEIGHT} />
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
