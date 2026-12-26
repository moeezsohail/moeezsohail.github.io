# Media delivery: deployment, costs and approvals

Status: **built and tested against a local simulation. Nothing has been created
at Cloudflare.** Every step below that touches an account needs the owner.

```
your Mac  --pnpm media upload-->  private R2 bucket
visitor   --media.moeezsohail.com-->  Worker (read only)  -->  R2 / edge cache
```

The site stays on GitHub Pages. It holds object keys, never credentials.

## Owner approval checklist

Approve each line before it is done.

- [ ] Cloudflare account secured with two-factor authentication.
- [ ] Payment method added if R2 asks for one, and the cost table below accepted.
- [ ] Workers Paid ($5/month) before real films launch, or the terms risk below
      accepted.
- [ ] Create buckets `portfolio-media-staging` and `portfolio-media-prod`,
      private, with r2.dev access and bucket custom domains off.
- [ ] Create one upload token per bucket (Object Read & Write, that bucket only,
      with an expiry date).
- [ ] Deploy the staging Worker. **This creates a DNS record** for
      `media-staging.moeezsohail.com`.
- [ ] Deploy the production Worker. **This creates a DNS record** for
      `media.moeezsohail.com`.
- [ ] Budget alert and rate limiting rule set up.
- [ ] Each first upload: the files in `.media-out/` have been looked through,
      films with speech have checked captions, and everyone recognisable agreed.
- [ ] Set the repository variable `MEDIA_BASE_URL`, then merge the manifest.

## Prerequisites

The `moeezsohail.com` zone must be active in the same Cloudflare account,
because Worker custom domains need it. If DNS is hosted elsewhere, stop: moving
nameservers is a separate decision that affects the live site and email.

## Staging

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

5. Upload synthetic media first, with `--env staging`, then check:

   - `pnpm media verify --base https://media-staging.moeezsohail.com`
   - A film seeks in Safari and on a real iPhone, and captions show.
   - A second request for the same file shows a cache hit in the logs or
     timings, and a ranged request returns 206.
   - Unpublishing returns 404 within about a minute.
   - The R2 metrics show the expected read counts.
   - `curl -X PUT` returns 405, and the r2.dev URL is disabled.

Then restore the manifest (`git restore content/media/manifest.json`).

## Production

Repeat the steps with `production` and `portfolio-media-prod`. After the first
real upload:

1. Set the GitHub Actions variable `MEDIA_BASE_URL` to
   `https://media.moeezsohail.com` (a public value, not a secret).
2. Commit `content/media/manifest.json` and open a pull request. CI fails if the
   site refers to a file the media host is not serving.

**Roll back:** revert the manifest commit and redeploy the site. For the Worker,
`npx wrangler rollback --config workers/media/wrangler.jsonc --env production`.
To take everything offline, remove the Worker's custom domain.

**Token rotation:** create a new token, replace the Keychain entries (add `-U`),
then revoke the old one. Revoke immediately if the Mac is lost.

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

The Worker's limit is approximate and counted per Cloudflare location, and a
refused request still counts as a Worker request. Also add the one free WAF rate
limiting rule for the media hostname (for example 200 requests per 10 seconds per
IP, block for 10 seconds), and check that video seeking does not trip it.

## Cost safeguards

Official prices read 2026-12-25; recheck before provisioning.

- R2: 10 GB-month, 1M writes and 10M reads free, egress free. Then $4.50 per
  million writes and $0.36 per million reads. Storage is $0.0185/GB-month for
  new subscriptions from 2027-01-01.
- Workers: Free allows 100,000 requests a day. Paid is $5/month with 10M
  requests included, then $0.30 per million.

| Scenario        | Stored | Media requests/month | Estimated monthly cost |
| --------------- | ------ | -------------------- | ---------------------- |
| Launch          | ~4 GB  | 80k                  | $0                     |
| Grown           | ~21 GB | 1.2M                 | ~$0.20                 |
| Viral           | ~21 GB | 30M                  | ~$19 (needs Paid)      |
| Sustained abuse | ~21 GB | 300M                 | ~$208                  |

- **Terms risk:** Cloudflare's CDN terms require non-Enterprise customers to use
  paid services such as the Developer Platform or Stream to serve video, and do
  not say whether the free tiers count.
- **No hard cap exists.** Budget alerts only send email. Spending limits do not
  cover R2. On Workers Free, going over the daily limit makes media stop loading
  instead of billing.
- The free storage allowance is per account, so staging and production share it.
  Keep staging to synthetic files.

## Monitoring

| What             | Where                                  | Act when                     |
| ---------------- | -------------------------------------- | ---------------------------- |
| Spend            | Billing > budget alert at $5 and $10   | Any email                    |
| Requests, errors | Workers > portfolio-media > Metrics    | 70k a day on Free; any 5xx   |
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
