# Deploying

Running Sheetmanagement costs nothing: Cloudflare's free plan and Google's free APIs are enough for an orchestra.

**Free or Workers Paid?** The app is written for the free plan: heavy work runs in the browser or in small steps of the cron job, so requests stay under its 10 ms CPU limit. Workers Paid ($5 a month) raises that limit to 30 s by default and lifts the daily caps on KV writes and Workers Logs. It's worth it once `/einstellungen/status` or the Workers Logs show Error 1102 (CPU limit exceeded), or for a large archive. Nothing in `cloudflare.config.ts` has to change when you switch.

## 1. Deploy the app

1. Create a free [Cloudflare account](https://dash.cloudflare.com/sign-up).
2. `pnpm cf auth login`
3. `pnpm run deploy` (`run` is needed: `pnpm deploy` is a built-in pnpm command). The app is then live at `https://noten.<your-account>.workers.dev`. Change `name` in `cloudflare.config.ts` (and `--worker` in the `secret` script in `package.json`) for another subdomain.

For the English interface: `APP_LANGUAGE=en pnpm run deploy`, or `APP_LANGUAGE=en` in a `.env` file. Pick the language before the first deploy; see [[Configuration]].

## 2. Connect Google

Follow [docs/setup-google.md](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/docs/setup-google.md) (about 15 minutes, free): a service account for Drive and Calendar, and Google sign-in. Values are stored as Cloudflare secrets, e.g. `pnpm secret ORCHESTRA_NAME`. All of them are listed in [`.dev.vars.example`](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/.dev.vars.example).

## 3. Check and prepare

Open `/einstellungen/status` on your deployment to check every connection, then `/einstellungen/daten` to set up the data.

## Your own domain (optional)

The app runs fine on `workers.dev`. To move it to an address like `noten.example.org`:

1. Add the domain to the same Cloudflare account as the Worker (its nameservers point to Cloudflare).
2. Workers & Pages → the Worker → **Settings → Domains & Routes → Add → Custom domain**: `noten.example.org`. Cloudflare creates the DNS record and the certificate.
3. `pnpm secret APP_URL` with `https://noten.example.org`. The `workers.dev` address then redirects there (308, path and query kept), so old bookmarks and calendar subscriptions keep working.
4. Google Cloud → the OAuth client: add `https://noten.example.org/auth/callback` under **Authorized redirect URIs** (keep the old one until everyone has moved).
5. If email is connected, connect it again on `/einstellungen/status` from the new address: links in emails use the address it was connected from.
6. Update the GitHub variable `APP_URL`.

Members sign in once more, and anyone who installed the app or turned on notifications does that again on the new address: browsers keep both per address.

## What gets created on Cloudflare

| Binding | What | Notes |
|---|---|---|
| `CACHE` (KV) | Cache of the archive index | Created on the first deploy; later deploys keep the one the Worker is bound to |
| `SHEET_LOCK` (Durable Object) | Lets read-modify-writes to the data take turns | Stores nothing; added to the worker by `scripts/wrap-worker.mjs` |
| `DB` (D1) | Push subscriptions, which reminders went out | See below |

To keep the database in the EU, create it before the first deploy with `pnpm cf d1 create --name noten --jurisdiction eu`; the deploy then uses it by its name. Its tables are in `migrations/`. D1 keeps 30 days of history ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)): `pnpm wrangler d1 time-travel restore noten --timestamp=…` (after `pnpm wrangler login`) goes back to any minute in that time. With `DRIVE_BACKUP_FOLDER_ID` set, a weekly JSON copy of all data also goes to a Drive folder, outside Cloudflare (see the setup guide, step 9).

## Reminders and background jobs

Web Push needs a key pair: `node scripts/vapid-keys.mjs`, then `pnpm secret VAPID_PUBLIC_KEY` and `pnpm secret VAPID_PRIVATE_KEY`. Members turn notifications on per device under **Profile**.

A Cron Trigger (every 10 minutes) runs whatever is due: filling caches, reminders about unanswered rehearsals, and rented music and lent instruments that are due, a daily check of the Google connection that notifies admins when it breaks, opening the orchestra's website like a visitor, the check for missing or short parts, and, if a retention period is set, removing names from old sign-ups and attendance. `/einstellungen/status` shows when each last ran.

## Watching that everything is up

- **The website:** once it has told the app where it is, the app opens its start page every ten minutes, and its concerts once everyone may see them. Two failures in a row notify the `MAINTAINERS`, and so does its return.
- **The app itself** can't report its own outage. Let a service outside check `<APP_URL>/api/health` every five minutes and send an email when it fails, for example [UptimeRobot](https://uptimerobot.com), whose free plan is open to associations. Add the website's address there too.
- **Until then**, `.github/workflows/uptime.yml` does it: GitHub starts it every 15 minutes at best, often much later, and it opens an issue.

## Email (optional)

An admin connects the orchestra's Google account on `/einstellungen/status` (Gmail, scope `gmail.send` only). Members without a Google account then get a sign-in link by email, and members without notifications get their reminders by email, with one-click answers. See "Email" in [docs/setup-google.md](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/docs/setup-google.md#email).

## Automatic deploys from GitHub

Every merge into `main` can deploy by itself (`.github/workflows/deploy.yml`): type-check, test, build, deploy, apply the database schema, run a smoke test against the live site, then deploy the public demo. It can also be started by hand under **Actions → Deploy → Run workflow**.

In the repository settings it needs:

- Secret `CLOUDFLARE_API_TOKEN`: a token from the template **Edit Cloudflare Workers** with **D1: Edit** added.
- Secret `CLOUDFLARE_ACCOUNT_ID`: shown by `pnpm cf auth whoami`.
- Variable `APP_URL`: e.g. `https://noten.<your-account>.workers.dev`.
- Variable `DEMO_URL` (optional): e.g. `https://noten-demo.<your-account>.workers.dev`, for the demo's smoke test.

The app's own settings stay Cloudflare secrets; the workflow doesn't touch them. Don't want a public demo? Delete the `demo` job.

## Checks on pull requests

`.github/workflows/ci.yml` runs `pnpm check`, `pnpm test` and `pnpm build`, and the end-to-end tests: Playwright opens the demo on a desktop and a phone size, goes through the main pages and the weekly flows and checks each page with axe for accessibility problems. Dependabot opens grouped update PRs every Monday.

## On Windows

Stop a running `pnpm preview` or `pnpm dev` before building again: the running Worker locks the build folder.

## Sign-in with the school account

Besides Google, email and password, and access links, the app can offer one OpenID Connect provider: Microsoft 365 / Entra ID, IServ, Moodle with an OIDC plugin, Keycloak and the like. Ask the school's IT and data protection officer first whether it may be used for this.

1. Register the app with the provider as a web application with the redirect address `https://<your address>/auth/oidc/callback` and the scopes `openid email profile`.
2. Set `OIDC_ISSUER` (the address before `/.well-known/openid-configuration`, for Entra ID `https://login.microsoftonline.com/<tenant id>/v2.0`), `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`, and `OIDC_LABEL` for the button ("IServ").
3. Entra ID and many school systems don't mark addresses as verified. If the school gives out the addresses and people can't pick their own, set `OIDC_TRUST_EMAIL=true`; otherwise the sign-in refuses them.

Members are matched by the email address the provider gives. If it isn't the one in "Mitglieder", add it to the member's other addresses (`Weitere Adressen`).
