'use client';

import { useEffect, useRef, useState } from 'react';
import type { VideoAsset } from '@/lib/media/types';

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Mount with key={film.id} so each film starts fresh. */
export function FilmPlayer({
  film,
  active,
  cue
}: {
  film: VideoAsset;
  active: boolean;
  /** Where to start, without playing. A new object seeks again. */
  cue?: { time: number };
}) {
  const video = useRef<HTMLVideoElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  // The cover hides the picture's controls until the first play, and returns
  // when the film ends.
  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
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

  // Show a requested moment in the controls, and begin playback there. Before
  // the video has loaded, setting currentTime sets where it will start.
  const [seenCue, setSeenCue] = useState<typeof cue>();
  if (seenCue !== cue) {
    setSeenCue(cue);
    if (cue) setTime(cue.time);
  }
  useEffect(() => {
    if (cue && video.current) video.current.currentTime = cue.time;
  }, [cue]);

  const chapter = film.chapters.findLast((entry) => time >= entry.start);

  const play = () => {
    video.current?.play().catch((error: DOMException) => {
      setPlaying(false);
      setLoading(false);
      if (error.name === 'NotSupportedError') setFailed(true);
    });
  };

  const toggle = () => {
    if (video.current?.paused) play();
    else video.current?.pause();
  };

  const retry = () => {
    setFailed(false);
    video.current?.load();
    play();
  };

  const fail = () => {
    setFailed(true);
    setLoading(false);
    setPlaying(false);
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
      // iPhone Safari only takes the video element itself fullscreen, and only
      // once it knows the video's size.
      const element = video.current as
        (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
      if (!element) return;
      const enter = () => {
        // Throws where the browser refuses; the film keeps playing inline.
        try {
          element.webkitEnterFullscreen?.();
        } catch {}
      };
      if (element.readyState > 0) enter();
      else {
        element.addEventListener('loadedmetadata', enter, { once: true });
        play();
      }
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
          // Nothing but the poster is fetched until someone asks to play.
          preload="none"
          playsInline
          width={film.width}
          height={film.height}
          aria-label={film.alt}
          onClick={toggle}
          onPlay={() => {
            setPlaying(true);
            setStarted(true);
            // Cleared by onPlaying once frames arrive.
            setLoading((video.current?.readyState ?? 0) < 3);
          }}
          onPause={() => {
            setPlaying(false);
            setLoading(false);
          }}
          onWaiting={() => setLoading(true)}
          onPlaying={() => setLoading(false)}
          onCanPlay={() => setLoading(false)}
          onEnded={() => setStarted(false)}
          onVolumeChange={(event) => {
            setMuted(event.currentTarget.muted);
            setVolume(event.currentTarget.volume);
          }}
          // React also passes a <source> or <track> error up to here. The
          // browser fires one for every source it skips, so only the video's
          // own errors count.
          onError={(event) => {
            if (event.target === event.currentTarget) fail();
          }}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        >
          {film.sources.map((source, index) => (
            <source
              key={source.src}
              src={source.src}
              type={source.type}
              media={source.media}
              // The browser gave up only once the last source has failed.
              onError={index === film.sources.length - 1 ? fail : undefined}
            />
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
        {!started && !failed && (
          <button
            type="button"
            className="player-cover"
            aria-label={`Play ${film.title}, ${clock(film.duration)}`}
            onClick={play}
          >
            <span className="player-cover-mark" aria-hidden="true" />
            <span className="player-cover-time">{clock(film.duration)}</span>
          </button>
        )}
        <p className="player-loading" role="status">
          {loading && !failed ? 'Loading…' : ''}
        </p>
        {failed && (
          <div className="player-error" role="alert">
            <p>This film couldn’t be played.</p>
            <div className="row">
              <button type="button" className="player-button" onClick={retry}>
                Try again
              </button>
              <a
                className="player-button"
                href={film.sources[film.sources.length - 1].src}
              >
                Open the video file
              </a>
            </div>
          </div>
        )}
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
        <button
          type="button"
          className="player-button"
          aria-pressed={muted}
          onClick={() => {
            if (video.current) video.current.muted = !muted;
          }}
        >
          Mute
        </button>
        <input
          type="range"
          className="player-volume"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          aria-label="Volume"
          aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)}%`}
          onChange={(event) => {
            const element = video.current;
            if (!element) return;
            element.volume = Number(event.target.value);
            element.muted = element.volume === 0;
          }}
        />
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
