import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Html5Audio, cancelRender, continueRender, delayRender, getRemotionEnvironment, useCurrentFrame } from "remotion";
import score from "./film/assets/score.mp3";
import type { Film } from "./film/film";
import { loadFilm } from "./film/load";

// "Dot": the studio's twenty-second film. The picture is drawn by video/film/film.ts and the score is made by video/film/score.py.
export const ArdenoFilm = () => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [film, setFilm] = useState<Film | null>(null);
  const [handle] = useState(() => delayRender("Loading the film", { timeoutInMilliseconds: 60000 }));
  const frame = useCurrentFrame();
  const { isRendering } = getRemotionEnvironment();

  useEffect(() => {
    if (!canvas.current) return;
    // `--scale=2` renders in 4K: the canvas follows the scale so nothing is enlarged.
    loadFilm(canvas.current, isRendering ? Math.max(1, Math.round(window.devicePixelRatio)) : 1).then(setFilm, cancelRender);
  }, [isRendering]);

  useLayoutEffect(() => {
    if (!film) return;
    // The studio preview takes fewer moments a frame, so it plays closer to full speed. Renders get the full motion blur.
    film.render(frame, isRendering ? undefined : 3);
    continueRender(handle);
  }, [film, frame, handle, isRendering]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#f4f4f2" }}>
      <canvas ref={canvas} style={{ width: "100%", height: "100%" }} />
      <Html5Audio src={score} />
    </AbsoluteFill>
  );
};
