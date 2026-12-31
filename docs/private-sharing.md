# Private sharing

Private films are served from `watch.moeezsohail.com` by their own Worker
(`workers/watch`), R2 bucket (`portfolio-media-private`, no public URL) and D1
database (`portfolio-watch`). Nothing about a private film is in this
repository or in the public site's build.

## Publish a film

Keep a spec file next to the export, outside this repository:

```json
{
  "film": "example-film",
  "edition": "private",
  "title": "Example film",
  "description": "Optional.",
  "file": "Example film.mp4",
  "posterAt": 12.5
}
```

`plan` encodes 720p, 1080p, the poster and a 4K copy into `.private-out/` next
to the spec. The 4K copy is a lossless remux (same video and audio streams,
metadata removed, fast start). The export is only read.

```bash
pnpm media private plan ~/exports/example/private.json
```

Check the output, then upload using the digest `plan` printed:

```bash
pnpm media private upload ~/exports/example/private.json --approve <digest>
```

Uploading the same film and edition again replaces the files and keeps its
links.

## Links

A link does not expire unless you give it a date. Each is independent. The full
URL is printed once; only its hash is stored, so save it somewhere private.

```bash
pnpm media share create example-film/private --label "Family"
```

```bash
pnpm media share create example-film/private --label "Preview" --expires 2027-02-01
```

```bash
pnpm media share list
```

```bash
pnpm media share revoke <link-id>
```

## Visibility and removal

Turn every link of an edition off, or back on:

```bash
pnpm media private visibility example-film/private private
```

```bash
pnpm media private visibility example-film/private unlisted
```

Delete an edition, its links and its stored files:

```bash
pnpm media private delete example-film/private --confirm example-film/private
```

```bash
pnpm media private status
```

The public upload command refuses any file that is stored as a private film.

## Deploying the Worker

The Worker is deployed by hand, not by GitHub Actions.

```bash
npx wrangler d1 migrations apply DB --remote --config workers/watch/wrangler.jsonc
```

```bash
npx wrangler deploy --config workers/watch/wrangler.jsonc
```

Local development uses `pnpm watch:migrate`, `pnpm watch:worker` (port 8788)
and `--env local` on the commands above.

## What revocation can and cannot do

- Every page and media request checks the database, so a revoked or expired
  link fails on its next request. Responses are never cached at the edge.
- A transfer already in progress can finish, and video that was buffered,
  downloaded or screen recorded cannot be recalled.
- Anyone holding a link can watch and forward it. There are no accounts or
  passwords.
- Worker invocation logs are off and errors record no URL. Cloudflare's own
  zone analytics still see request paths, which contain the token.

## Cost

Everything runs on free allowances: R2 (10 GB stored), Workers Free (100,000
requests a day, shared with the public media Worker) and D1. The upload command
stops before stored private media passes 8 GB. R2 bills by usage rather than
stopping at the free allowance, so keep an eye on the dashboard.

Cloudflare's terms limit serving video through its CDN to its paid developer
services. Whether free R2 and Workers usage counts is not stated, so
Cloudflare could restrict delivery after notice.
