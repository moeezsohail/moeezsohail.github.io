# moeezsohail.com

A static Next.js site on GitHub Pages: a desktop-style portfolio with Photos,
Films, Projects, About and Résumé.

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm build               # static export in out/
node scripts/serve-out.mjs   # serve out/ on http://127.0.0.1:4317
```

Checks: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`,
`pnpm check:repo`, and `pnpm test:e2e` after a build (set `PW_CHANNEL=chrome`
to use an installed Chrome).
Browser tests expect the synthetic media: once real media is published, run
`rm content/media/manifest.json && pnpm media:fixtures && pnpm build` first, then
`git restore content public`.

Media: [docs/media.md](docs/media.md) covers publishing and local preview,
[docs/media-deployment.md](docs/media-deployment.md) covers Cloudflare setup,
costs and approvals. All media here is synthetic placeholder art.

Private sharing lives in a separate private repository, `media-studio`. Before a
production upload this repository asks its database, read only, which exports are
private and refuses to publish them.
