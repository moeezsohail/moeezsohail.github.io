'use client';

import { useEffect, useRef } from 'react';
import { largest, srcSet } from '@/lib/media';
import type { ImageAsset } from '@/lib/media/types';

export function Lightbox({
  images,
  index,
  onStep,
  onClose
}: {
  images: ImageAsset[];
  index: number;
  onStep: (image: ImageAsset) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const image = images[index];
  const step = (delta: number) =>
    onStep(images[(index + delta + images.length) % images.length]);

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => {
      element?.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="lightbox"
      aria-label="Photograph viewer"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') step(1);
        if (event.key === 'ArrowLeft') step(-1);
      }}
    >
      <div className="lightbox-bar">
        <div className="lightbox-heading">
          <h2 className="lightbox-title">{image.title}</h2>
          {image.placeholder && <span className="pill">PLACEHOLDER</span>}
        </div>
        <button type="button" className="lightbox-button" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="lightbox-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={image.id}
          src={largest(image)}
          srcSet={srcSet(image)}
          sizes="100vw"
          alt={image.alt}
        />
      </div>
      <div className="lightbox-bar">
        <p aria-live="polite">
          {image.caption} ({index + 1} of {images.length})
        </p>
        <div className="row">
          <button
            type="button"
            className="lightbox-button"
            onClick={() => step(-1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="lightbox-button"
            onClick={() => step(1)}
          >
            Next
          </button>
        </div>
      </div>
    </dialog>
  );
}
