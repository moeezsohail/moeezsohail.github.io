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
  const player = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  // Captions start on whenever there is speech to follow.
  const [captions, setCaptions] = useState(film.speech);

  useEffect(() => {
    const track = video.current?.textTracks[0];
    if (track) track.mode = captions ? 'showing' : 'hidden';
  }, [captions]);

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
    // The whole player, so its controls and chapters come along.
    if (player.current?.requestFullscreen) {
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : player.current.requestFullscreen();
      change.catch(() => {});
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
    <div className="player" ref={player}>
      <div className="player-stage">
        <video
          ref={video}
          // Captions from the media host are only readable with CORS.
          crossOrigin={
            film.captions?.src.startsWith('http') ? 'anonymous' : undefined
          }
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
          {film.captions && (
            <track
              kind="captions"
              src={film.captions.src}
              srcLang={film.captions.srclang}
              label={film.captions.label}
              default={film.speech}
            />
          )}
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
        {film.captions && (
          <button
            type="button"
            className="player-button"
            aria-pressed={captions}
            onClick={() => setCaptions((value) => !value)}
          >
            Captions
          </button>
        )}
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
