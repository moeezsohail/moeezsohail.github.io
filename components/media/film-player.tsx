'use client';

import { useEffect, useRef, useState } from 'react';
import type { VideoAsset } from '@/lib/media/types';

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Mount with key={film.id} so each film starts fresh. */
export function FilmPlayer({
  film,
  active
}: {
  film: VideoAsset;
  active: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  // Hidden windows must not keep playing.
  useEffect(() => {
    if (!active) video.current?.pause();
  }, [active]);

  const chapter = film.chapters.findLast((entry) => time >= entry.start);

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) element.play().catch(() => setPlaying(false));
    else element.pause();
  };

  const seek = (seconds: number) => {
    if (video.current) video.current.currentTime = seconds;
    setTime(seconds);
  };

  const fullscreen = () => {
    if (stage.current?.requestFullscreen) {
      stage.current.requestFullscreen().catch(() => {});
    } else {
      // iPhone Safari only takes the video element itself fullscreen.
      (
        video.current as HTMLVideoElement & {
          webkitEnterFullscreen?: () => void;
        }
      )?.webkitEnterFullscreen?.();
    }
  };

  return (
    <div className="player">
      <div className="player-stage" ref={stage}>
        <video
          ref={video}
          poster={film.poster}
          preload="metadata"
          playsInline
          aria-label={film.alt}
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        >
          {film.sources.map((source) => (
            <source key={source.src} src={source.src} type={source.type} />
          ))}
        </video>
        {film.placeholder && <span className="pill">PLACEHOLDER FOOTAGE</span>}
      </div>
      <div className="player-bar">
        <button type="button" className="player-play" onClick={toggle}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          min={0}
          max={film.duration}
          step={0.1}
          value={Math.min(time, film.duration)}
          aria-label="Playback position"
          aria-valuetext={`${clock(time)} of ${clock(film.duration)}`}
          onChange={(event) => seek(Number(event.target.value))}
        />
        <span className="player-clock">
          {clock(time)} / {clock(film.duration)}
        </span>
        <button type="button" className="player-button" onClick={fullscreen}>
          Fullscreen
        </button>
      </div>
      {film.chapters.length > 0 && (
        <div className="player-chapters" role="group" aria-label="Chapters">
          {film.chapters.map((entry) => (
            <button
              key={entry.start}
              type="button"
              className="player-button"
              aria-current={entry === chapter ? 'true' : undefined}
              onClick={() => seek(entry.start)}
            >
              {entry.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
