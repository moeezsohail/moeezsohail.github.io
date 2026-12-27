# Publishing media

`pnpm media` turns local exports into web files. Originals are only read: they
are never copied or uploaded, and nothing is watermarked. Films need `ffmpeg`.

## The source folder

Keep it outside this repository, with a `media.json` listing each file:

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
    },
    {
      "file": "talk.mov",
      "id": "talk",
      "collection": "films",
      "title": "Talk",
      "alt": "Describe the film",
      "caption": "Where or how it was made",
      "placeholder": false,
      "speech": true,
      "captions": "talk.vtt",
      "captionsLanguage": "en",
      "chapters": [{ "title": "Opening", "start": 0 }]
    }
  ]
}
```

- `collection` is `photos`, `wallpapers`, `projects` or `films`.
- Project previews are matched by id: `project-humza-prints`,
  `project-tripsova`, `project-pomostep`, `project-cvent`.
- Every film must say whether it has `speech`. With speech, a WebVTT file is
  required. Notes, styles, cue settings and markup are stripped from it.
- Everything listed (titles, alt text, captions) becomes public.

## What gets published

| Kind   | Output                                        | Limit       |
| ------ | --------------------------------------------- | ----------- |
| Images | WebP, up to 800, 1600 and 2400 px on any edge | 5 MB each   |
| Films  | 720p WebM and MP4, plus a poster              | 200 MB each |
| Tracks | Rebuilt WebVTT                                | 200 KB      |

EXIF, location and container metadata are removed. HDR footage is refused;
export it in SDR. Cleaning metadata does not check what is **visible**: look for
faces, plates, addresses and screens yourself.

Object keys are `v1/<id>/<hash of the file>/<variant>`. A changed file gets a new
key, so responses can be cached forever.

## Showcase films

Add `"showcase": true` to a film whose picture and sound matter. It is published
as H.264 only: 720p for screens under 768 px and 1080p for larger ones, at the
source frame rate, with AAC audio copied unchanged. `"posterAt": 35.5` picks the
poster frame by time in seconds, for any film (default: the first frame).

The `alt`, `caption` and soundtrack become public. Clear the rights to any music
before uploading to staging or production.

## Commands

```bash
pnpm media plan ~/exports/trip
```

A dry run. It encodes into `.media-out/` (ignored by Git), lists every file and
size, and prints a digest of the sources and their details. No network is used.

```bash
pnpm media upload --env production --approve <digest>
```

Sends exactly the files `plan` wrote, without encoding them again; editing one
or its details voids the approval. Then publishes and updates
`content/media/manifest.json`. Existing keys are never overwritten, and new
files are not served until all of them have arrived. Commit the manifest and
merge it to put the media on the site. Staging uploads write
`.media-staging.json` instead and leave the site's manifest alone. Replacing or
unpublishing a placeholder in production also deletes its files from
`public/media`; commit those deletions with the manifest.

```bash
pnpm media unpublish ridge --env production
```

Stops serving the asset within about a minute and keeps the files. Add
`--delete --confirm ridge` to erase them for good. Copies that browsers or
people already downloaded cannot be recalled. If an upload of that id never
finished, the command says to run it again once no upload is running.

Uploading a new version of a published id keeps the old files served, so the
live site does not break before it is redeployed. **To withdraw an old version**
(for example it showed something private), unpublish with `--delete` first, then
upload the fixed one.

`pnpm media status --env <env>` lists what is stored and published.
`pnpm media verify` checks that every file the manifest needs is being served.

## Social previews

The build makes a 1200×630 JPEG for each photo, film and project with artwork
(`app/social/[...path]/route.ts`), so it reads those files from the media host.
Each is served from the site itself, not the media host: after unpublishing, its
preview stays up until the site is redeployed. Sharing services also keep their
own copies.

## Local preview, no Cloudflare account

```bash
pnpm media upload ~/exports/trip --env local
```

```bash
pnpm media:worker
```

```bash
NEXT_PUBLIC_MEDIA_BASE_URL=http://127.0.0.1:8787 pnpm dev
```

This uses a simulated Worker and bucket stored under `workers/media/.wrangler`.
**Do not commit the manifest afterwards:** production does not have those files.
`git restore content/media/manifest.json` puts it back.

## Placeholders

Uploading does not remove the placeholders already on the site. Remove each one
you have replaced; no credentials are needed, and it cannot be uploaded again
without recreating it:

```bash
pnpm media unpublish first-light --env production
```

`pnpm media:fixtures` recreates the synthetic media in `public/media`
(`pnpm media local <folder>` does the same for your own placeholders). The
repository is public, so only items marked `"placeholder": true` may be written
there, and `pnpm check:repo` rejects anything else.
