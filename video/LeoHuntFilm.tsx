import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Html5Audio, cancelRender, continueRender, delayRender, getRemotionEnvironment, useCurrentFrame } from "remotion";
import score from "./leo-hunt/assets/score.mp3";
import type { Film } from "./leo-hunt/film";
import { FPS } from "./leo-hunt/film";
import { loadFilm } from "./leo-hunt/load";
import { POEM } from "./leo-hunt/poem";

const part = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

// The poem, written along the bottom as it is read, for everybody who watches with the sound off.
const Poem = ({ beat }: { beat: number }) => {
  const line = POEM.find(([, spoken, leaves]) => beat >= spoken[0] - 0.2 && beat < leaves);
  if (!line) return null;
  const [text, spoken, leaves] = line, out = 1 - part(beat, leaves - 0.35, leaves);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", opacity: out }}>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 210, opacity: part(beat, spoken[0] - 0.2, spoken[0] + 0.4), background: "linear-gradient(to top, rgba(14,2,5,.86), rgba(14,2,5,.62) 42%, rgba(14,2,5,0))" }} />
      <div style={{ position: "relative", marginBottom: 38, font: "italic 500 50px/1.2 FilmCormorant, serif", letterSpacing: "0.012em", color: "#fdf3e1", textShadow: "0 2px 14px rgba(14,2,5,.9)", whiteSpace: "pre" }}>
        {text.split(" ").map((word, i) => {
          const p = part(beat, spoken[i] - 0.15, spoken[i] + 0.35), ease = 1 - (1 - p) ** 3;
          return <span key={i} style={{ display: "inline-block", opacity: ease, transform: `translateY(${(1 - ease) * 12}px)` }}>{word + (i < spoken.length - 1 ? " " : "")}</span>;
        })}
      </div>
    </AbsoluteFill>
  );
};

// "And to All, a Good Hunt": the Secret Santa Hunt at NOCTELLE '26, told as a bedtime story. The picture is drawn by video/leo-hunt/film.ts and the score is made by video/leo-hunt/score.py.
export const LeoHuntFilm = () => {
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
    film.render(frame, isRendering ? undefined : 2);
    continueRender(handle);
  }, [film, frame, handle, isRendering]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <canvas ref={canvas} style={{ width: "100%", height: "100%" }} />
      {film && <Poem beat={(frame / FPS) * 2} />}
      <Html5Audio src={score} />
    </AbsoluteFill>
  );
};
