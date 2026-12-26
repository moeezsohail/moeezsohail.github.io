'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { appPath } from '@/lib/apps';
import { largest, photos } from '@/lib/media';
import { Lightbox } from '../media/lightbox';
import { Picture } from '../media/picture';

const categories = [
  'All',
  ...new Set(photos.flatMap((photo) => photo.category ?? []))
];

export function PhotosApp({ selected }: { selected?: string }) {
  const router = useRouter();
  const [category, setCategory] = useState('All');
  const shown = photos.filter(
    (photo) => category === 'All' || photo.category === category
  );
  // A deep link may point outside the current filter.
  const viewable = shown.some((photo) => photo.id === selected)
    ? shown
    : photos;
  const index = viewable.findIndex((photo) => photo.id === selected);

  return (
    <div className="pad stack">
      <div className="row between">
        <div className="row" role="group" aria-label="Filter photos">
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              className="chip"
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {shown.some((photo) => photo.placeholder) && (
          <span className="pill pill-light">PLACEHOLDER ARTWORK</span>
        )}
      </div>
      <ul className="photo-grid">
        {shown.map((photo) => (
          <li key={photo.id}>
            <Link
              href={appPath('photos', photo.id)}
              className="photo-card"
              scroll={false}
            >
              <Picture image={photo} sizes="(max-width: 767px) 100vw, 440px" />
              <span className="row between">
                <span className="photo-title">{photo.title}</span>
                <span className="muted">{photo.category}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {index >= 0 && (
        <>
          <noscript>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={largest(viewable[index])} alt={viewable[index].alt} />
          </noscript>
          <Lightbox
            images={viewable}
            index={index}
            onStep={(photo) =>
              router.replace(appPath('photos', photo.id), { scroll: false })
            }
            onClose={() => router.push(appPath('photos'), { scroll: false })}
          />
        </>
      )}
    </div>
  );
}
