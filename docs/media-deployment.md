# Media delivery: deployment, costs and approvals

Status: **built and tested against a local simulation. Nothing has been created
at Cloudflare.** Every step below that touches an account needs the owner.

```
your Mac  --pnpm media upload-->  private R2 bucket
visitor   --media.moeezsohail.com-->  Worker (read only)  -->  R2 / edge cache
```

The site stays on GitHub Pages. It holds object keys, never credentials.

## Current state of the domain

Checked in public DNS on 2026-12-25. `moeezsohail.com` already uses Cloudflare
nameservers. The apex and `www` point straight at GitHub Pages and are **not**
proxied. There are no `media` or `media-staging` records, and no MX records.
Nothing about the live site's records changes. The owner should confirm that the
zone is in the account that will hold the bucket.

## Staging: exact resources

| Resource      | Name                                       | Expected cost |
| ------------- | ------------------------------------------ | ------------- |
| R2 bucket     | `portfolio-media-staging`, private         | $0            |
| Worker        | `portfolio-media-staging`                  | $0 (Free)     |
| Custom domain | `media-staging.moeezsohail.com`            | $0            |
| Rate limit    | namespace `5001`, 600 requests/60 s per IP | $0            |
| Logs          | Workers Logs, every request                | $0            |
| R2 API token  | Object Read & Write, this bucket, 30 days  | $0            |
| WAF rate rule | the zone's one free rule (below)           | $0            |

**DNS changes:** one record for `media-staging`, created by Cloudflare when the
Worker deploys, plus a certificate for that hostname. The hostname appears in
public certificate logs, and the certificate stays after the domain is removed.
Production later adds the same for `media`. Deployment fails if either hostname
already has a CNAME.

**Expected cost: $0** while staging holds a few synthetic files. Adding R2 means
checking out an R2 subscription, which may require a payment method; usage past
the free allowance is billed automatically.

## Approval checkpoints

Stop at each and get a yes before going on.

| #   | Approve                                                                 | Undo                        |
| --- | ----------------------------------------------------------------------- | --------------------------- |
| 1   | Two-factor authentication on, R2 subscription added, budget alert at $5 | Cancel the subscription     |
| 2   | Create the staging bucket                                               | Delete the empty bucket     |
| 3   | Deploy the staging Worker (**creates DNS and a certificate**)           | Step R2 below               |
| 4   | Create the staging token and upload synthetic files                     | Revoke the token, unpublish |
| 5   | Add the WAF rule                                                        | Delete the rule             |
| 6   | Staging checks pass: decide on production                               | -                           |
| 7   | Workers Paid ($5/month), or accept the video terms risk                 | Downgrade                   |
| 8   | Production bucket, Worker, `media` DNS record and token                 | As above                    |
| 9   | Each real upload, after looking through `.media-out/`                   | `unpublish --delete`        |
| 10  | Set `MEDIA_BASE_URL` and merge the manifest (**goes live**)             | Revert the commit           |

## Staging steps

1. Sign in (opens a browser; wrangler keeps the token outside the repository).

```bash
npx wrangler login
```

2. Create the bucket and confirm public access is off.

```bash
npx wrangler r2 bucket create portfolio-media-staging
```

```bash
npx wrangler r2 bucket dev-url get portfolio-media-staging
```

```bash
npx wrangler r2 bucket domain list portfolio-media-staging
```

3. Deploy the Worker.

```bash
npx wrangler deploy --config workers/media/wrangler.jsonc --env staging
```

4. In the dashboard, R2 > Manage API tokens, create the token. Store the three
   values in the Keychain. Each command prompts, so nothing lands in shell
   history.

```bash
security add-generic-password -s portfolio-media-staging -a account-id -w
```

```bash
security add-generic-password -s portfolio-media-staging -a access-key-id -w
```

```bash
security add-generic-password -s portfolio-media-staging -a secret-access-key -w
```

`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` in the
environment override the Keychain.

5. Upload **synthetic** files only. Make a folder as described in
   [media.md](media.md), then:

```bash
pnpm media plan ~/exports/staging-test
```

```bash
pnpm media upload --env staging --approve <digest>
```

Staging writes `.media-staging.json` (ignored by Git), never the site's manifest.

6. Check all of these:

```bash
pnpm media verify --env staging --base https://media-staging.moeezsohail.com
```

- A film plays, seeks and shows captions in Chrome, Safari and a real iPhone.
- A repeated request is a cache hit, and a ranged request returns 206.
- A film over 50 MB still caches (the background copy has a 30 second limit).
- `curl -X PUT` returns 405, and a made-up key returns 404.
- Unpublishing returns 404 within about a minute, cached or not.
- More than 600 requests a minute from one address returns 429.
- R2 metrics show the expected operation counts.
- The `workers.dev` and preview URLs are off in the Worker's settings.

## Production

Repeat steps 2 to 4 with `production` and `portfolio-media-prod` (the Worker is
named `portfolio-media-production`). Then, for real media:

```bash
pnpm media plan ~/exports/first-release
```

Look through `.media-out/`, then upload exactly those files:

```bash
pnpm media upload --env production --approve <digest>
```

Then remove the placeholder photos, one command each:
`pnpm media unpublish <id> --env production` for `blue-hour-ridge`,
`first-light`, `long-shadows`, `quiet-valley`, `evening-road` and
`overcast-study`.

Set the GitHub Actions variable `MEDIA_BASE_URL` to
`https://media.moeezsohail.com` (public, not a secret), commit the manifest and
open a pull request. CI fails if the site refers to a file that is not being
served.

CI builds the real site, then regenerates the synthetic media and runs the
browser tests against that, so published content does not affect them. The tests
therefore do not check real media: look through the site locally, and run
`pnpm media verify`, before merging a release.

## Rollback

| Id  | Problem                  | Action                                                                                                                                                                  |
| --- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Bad file published       | `pnpm media unpublish <id> --env <env>`, add `--delete --confirm <id>` to erase                                                                                         |
| R2  | Worker broken or abused  | `npx wrangler rollback --config workers/media/wrangler.jsonc --env <env>`; to stop all traffic, remove its custom domain in the dashboard (the DNS record goes with it) |
| R3  | Site shows broken media  | Revert the manifest commit and let Pages redeploy                                                                                                                       |
| R4  | Leaked or lost token     | Revoke it in R2 > Manage API tokens, create another, replace the Keychain entries (add `-U`)                                                                            |
| R5  | Abandon staging entirely | Unpublish and delete every id, remove the custom domain, `npx wrangler delete --config workers/media/wrangler.jsonc --env staging`, delete the bucket, revoke the token |

## Protections

| Risk                  | Protection                                                        |
| --------------------- | ----------------------------------------------------------------- |
| Reading private files | Only web derivatives are uploaded; only published keys are served |
| Listing or writing    | Worker has no list or write path; GET, HEAD and OPTIONS only      |
| Cache busting         | Exact key pattern, query strings refused                          |
| Request floods        | Worker rate limit per IP, plus the zone rule below                |
| Hotlinking            | Foreign `Origin` or `Referer` refused (easy to bypass on purpose) |
| Bad index             | Fails closed                                                      |
| Runaway storage       | Uploads stop at 9 GB per bucket                                   |
| Leaked credentials    | Keychain, one bucket per token, expiry, repository check          |

Published media is public: anyone can download and keep it.

The Worker's limit is approximate and counted per Cloudflare location, a refused
request still runs the Worker, and someone with many addresses can avoid it. Add
the one free WAF rate limiting rule as well. The free plan matches on path, not
hostname: use "URI path starts with `/v1/`", 200 requests per 10 seconds per IP,
block for 10 seconds. The site itself is not proxied, so the rule only touches
the media hosts. Check that video seeking does not trip it.

## Cost safeguards

From Cloudflare's pages on 2026-12-25; recheck before provisioning.

- [R2](https://developers.cloudflare.com/r2/pricing/): 10 GB-month, 1M Class A
  and 10M Class B operations free; egress free; then $4.50 and $0.36 per million.
  Storage is $0.0185/GB-month for subscriptions started from 2027-01-01. Usage
  rounds up to the next unit.
- [Workers](https://developers.cloudflare.com/workers/platform/pricing/): Free
  allows 100,000 requests a day, then returns errors until midnight UTC. Paid is
  from $5/month with 10M requests and 30M CPU ms, then $0.30 and $0.02 per
  million.
- [Logs](https://developers.cloudflare.com/observability/pricing/): Free stops
  collecting at 0.5 GB a day; Paid includes 50 GB a month, then $0.25/GB.

| Scenario        | Stored | Media requests/month | Estimated monthly cost |
| --------------- | ------ | -------------------- | ---------------------- |
| Launch          | ~4 GB  | 80k                  | $0, or $5 on Paid      |
| Grown           | ~21 GB | 1.2M                 | ~$0.20, or ~$5.20      |
| Viral           | ~21 GB | 30M                  | ~$19 (needs Paid)      |
| Sustained abuse | ~21 GB | 300M                 | ~$208                  |

These are planning guesses. A seeking video makes many requests.

**Video terms.** The [CDN terms](https://www.cloudflare.com/service-specific-terms-application-services/)
(updated 2026-12-14) require non-Enterprise customers to use specific Paid
Services, "e.g., the Developer Platform, Images, and Stream", to serve video and
other large files, and allow Cloudflare to limit access otherwise. The
[Developer Platform terms](https://www.cloudflare.com/service-specific-terms-developer-platform/)
do not mention video, and no page says whether free R2 or Workers usage counts
as a Paid Service. A new [subscription agreement](https://www.cloudflare.com/terms/)
takes effect 2027-01-15; review it before launch. Recommendation: Workers Paid
before real films launch. This reduces the risk but is not a written permission.

**No hard cap exists.** [Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/)
only email. [Spending limits](https://developers.cloudflare.com/billing/manage/spend-management/)
can block Workers but do not cover R2 or guarantee a maximum invoice. The free
R2 allowance is per account, so staging and production share it.

## Monitoring

| What             | Where                                  | Act when                     |
| ---------------- | -------------------------------------- | ---------------------------- |
| Spend            | Billing > budget alert at $5 and $10   | Any email                    |
| Requests, errors | Each Worker > Metrics                  | 70k a day on Free; any 5xx   |
| Logs             | Workers Logs (10% sampled, kept days)  | `media request failed`       |
| Reads, storage   | R2 > bucket > Metrics                  | 7 GB stored, 7M reads        |
| Cache effect     | R2 reads compared with Worker requests | Reads close to every request |
| Uptime           | `pnpm media verify`, monthly           | Any missing file             |
| Token expiry     | Calendar reminder                      | Two weeks before             |

**If abused:** tighten the WAF rule, then remove the Worker's custom domain to
stop traffic. The site itself stays up.

## Not yet verified

These need the real services: edge cache hits on the custom domain, billing of
binding reads, the zone rule with video seeking, Safari and iPhone playback, and
that `workers.dev` and preview URLs are off after deploying.
