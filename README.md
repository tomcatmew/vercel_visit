# Vercel Visit

A small personal web proxy for Vercel. You type an address, the Vercel server
(US, region `iad1` by default) fetches the page, and you browse it through your
own `*.vercel.app` domain.

## Use

- Open the home page, type an address, press **Go**.
- Or write the address straight into the URL bar:
  `https://<your-app>.vercel.app/p/https/bbs.acgrip.com/thread-1397-1-1.html`

Links, images, CSS, forms, logins (cookies) and file downloads on the page keep
going through the proxy.

## Deploy

1. Push this folder to GitHub (`tomcatmew/vercel_visit`).
2. On [vercel.com](https://vercel.com) → **Add New… → Project** → import the repo.
   Framework is detected as Next.js; no settings to change.
3. Recommended: under **Settings → Environment Variables** add `PROXY_PASSWORD`
   with a password of your choice, then redeploy. Without it, anyone who finds
   the URL can use your proxy and spend your Vercel quota.

## Run locally

```
npm install
npm run dev
```

## How it works

| File | Purpose |
| --- | --- |
| `app/route.ts` | Home page (address box, or password box) |
| `app/vv/go/route.ts` | Turns a typed address into a `/p/...` URL |
| `app/vv/login/route.ts` | Password check, sets the login cookie |
| `app/p/[...path]/route.ts` | The proxy endpoint: `/p/<scheme>/<host>/<path>` |
| `app/[...path]/route.ts` | Catches stray root-relative URLs and sends them back into the proxy using the Referer |
| `lib/proxy.ts` | Fetches the target, fixes headers, redirects and cookies |
| `lib/rewrite.ts` | Rewrites URLs in HTML/CSS and injects a small script for fetch/XHR |

## Limits

- Sites that sit behind Cloudflare (or similar) may block or challenge requests
  coming from datacenter IPs such as Vercel's. The proxy cannot solve those
  challenges.
- Heavily JavaScript-driven sites (video players, single-page apps, websockets)
  may partly break. Classic sites and forums work best.
- Vercel limits: about 4.5 MB per upload, 60 s per request on the Hobby plan.
- Vercel's fair-use guidelines do not allow using the platform as a general
  proxy/VPN service. Keep this for light personal use.
