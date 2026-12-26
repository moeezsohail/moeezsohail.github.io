# Publishing media

`pnpm media:publish <folder>` turns local exports into web files and updates
`content/media/manifest.json`. It never uploads anything and never copies an
original. It needs `ffmpeg` for films.

Keep the folder outside this repository, with a `media.json` listing each file:

```json
{
  "items": [
    {
      "file": "ridge.jpg",
      "id": "ridge",
      "collection": "photos",
      "category": "Travel",
      "title": "Ridge",
      "alt": "Describe what is in the picture",
      "caption": "Where or how it was made",
      "placeholder": false
    }
  ]
}
```

- `collection` is `photos`, `wallpapers`, `projects` or `films`.
- Project previews are matched by id: `project-humza-prints`,
  `project-tripsova`, `project-cvent`.
- Films may add `"chapters": [{ "title": "Opening", "start": 0 }]`.
- Run with `--dry-run` first to check the list.
- Remove an entry by deleting it from the manifest and its files from
  `public/media`.

Images become WebP at up to 800, 1600 and 2400 px wide. Films become 720p WebM
and MP4 with a poster. Metadata, including location, is removed.

**Real media must not be committed yet.** The repository is public and there is
no private storage, so `pnpm check:repo` rejects anything in `public/media`
that is not marked as a placeholder. To preview real work, publish it and do
not commit the result. `pnpm media:fixtures` recreates the placeholders.

Films have no caption track support yet. Add it before publishing speech.
