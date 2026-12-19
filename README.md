# The Island

A web app (mobile-friendly, installable) of story-based guided relaxation sessions set in places around a fictional island, structured as a gentle 100-day programme. New sessions arrive weekly.

Sessions are evidence-informed relaxation practice, not a treatment or medical device. Not for use while driving or doing anything that needs your full attention.

Planned stack: Astro + a small Svelte audio player, hosted on Cloudflare. Work in progress (November 2026).

## Releasing a session

Merging the pull request that sets `released: true` on a finished session's `content/sessions/NNN/script.md` is that session's release. The `release-session` workflow then runs the safety lint on the script again and copies the staged audio, picture and transcript from `staging/NNN/` in the private staging bucket to `sessions/NNN/` in a separate public bucket on R2 (`release` in `scripts/pipeline.config.json`). If the lint fails or a staged file is missing, nothing is copied and the run fails. Only `scripts/release-session.mjs` writes to the public prefix. To retry one day by hand, run the workflow with its day number; it only runs on `main`.

Repository secrets it needs (names only, added by Jordan): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (private staging) and `R2_PUBLIC_BUCKET` (a different bucket, the only one served publicly).

## Sharing the two calm numbers (optional)

After rating a session, a listener can choose to send their two numbers anonymously (`specs/share-rating.md`). The app never shows the question until `PUBLIC_SHARE_URL` is set. The Worker in `worker/share/` stores counts only and has no route that reads them.

Jordan's steps to turn it on:

1. Create a KV namespace: `npx wrangler kv namespace create SHARE_COUNTS`, and put its id in `worker/share/wrangler.toml`.
2. In the same file set `ALLOWED_ORIGIN` to the app's web address (no trailing slash).
3. Deploy: `cd worker/share && npx wrangler deploy`.
4. Set `PUBLIC_SHARE_URL` to the Worker's address as a build variable in Cloudflare Pages, and redeploy the app.
5. Read the counts in the Cloudflare dashboard (Workers KV, keys like `day:3:before:2:after:4`).

## Going live

Nothing here deploys itself. Jordan puts the app on Cloudflare Pages' free address first (`<project>.pages.dev`) and attaches a domain later.

First ask the app whether it is ready:

```
npm run build
npm run check:launch
```

It prints, in plain words, each thing still missing: the support page still showing its placeholder, a released session without audio, a transcript or a picture (`image:` in its front matter), or a build without the manifest, icons or service worker. It stays red until all of them are fixed, then says the app may go live.

Cloudflare Pages steps:

1. In the Cloudflare dashboard open Workers & Pages, choose Create, then Pages, then Connect to Git, and pick this repository.
2. Set the production branch to `main`.
3. Build settings: framework preset None; build command `npm run build` (it also adds the built files to the service worker, so do not use `astro build` alone); build output directory `dist`.
4. Environment variables (Production): `NODE_VERSION` set to `22`. Add `PUBLIC_SHARE_URL` only if you turned on sharing (see above). Leave everything else unset.
5. Choose Save and Deploy. Open the `.pages.dev` address on a phone, visit it once, then use the browser's "Install app" or "Add to Home Screen".
6. Check it opens in airplane mode after that first visit.

Attaching a domain later: in the Pages project choose Custom domains, then Set up a custom domain, enter the domain and follow the DNS steps Cloudflare shows (if the domain is already on Cloudflare it adds the record for you). The app uses only root-relative addresses, so it needs no rebuild. If you use the sharing Worker, change `ALLOWED_ORIGIN` in `worker/share/wrangler.toml` to the new address and redeploy it.
