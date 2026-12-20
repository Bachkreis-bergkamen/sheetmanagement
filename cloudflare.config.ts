// Cloudflare Workers config (adapter-cloudflare 10, in place of wrangler.toml). Safe to commit: it
// contains no ids or secrets. Deployment-specific values (orchestra name, Google ids, keys) are
// set per deployment as Worker secrets; see .dev.vars.example for the list.
// `vite build` resolves this file into .cloudflare/output, which `cf deploy --prebuilt` uploads.
import { bindings, defineConfig, exports, triggers } from 'cf/config';

const compatibilityDate = '2026-10-01';

// Workers Logs: CPU time and outcome per request with its path, so pages that run into the free
// plan's 10 ms CPU limit (Error 1102) can be found. Free plan: 200,000 events a day, kept 3 days;
// Workers Paid: 20 million a month, kept 7 days.
// The code is written for the free plan. On Workers Paid the CPU limit is 30 s by default; there
// is no limits.cpuMs here: that setting is for Workers Paid, and this config stays deployable on
// both.
const observability = { enabled: true, headSamplingRate: 1 };

// Keep variables and secrets set in the Cloudflare dashboard when deploying (wrangler.toml had
// keep_vars). The new config has no such field, so it goes into the upload's metadata directly.
const keepDashboardSettings = {
	metadata: { keep_bindings: ['plain_text', 'json', 'secret_text', 'secret_key'] }
};

// Opt-in features (docs/wiki/Configuration.md) from the build's environment: the deploy workflow
// passes the GitHub variable FEATURES_ON, so the deployment's choice comes with every upload. A
// variable set only in the dashboard makes `cf deploy` stop in CI, and --force would drop it.
// Unset, the Worker keeps whatever the dashboard has. (No Node types here: hence the cast.)
const buildEnv = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const featuresOn = buildEnv.FEATURES_ON?.trim();

export default defineConfig(({ mode }) => ({
	worker: mode === 'demo' ? demo : production
}));

const production = {
	name: 'noten',
	compatibilityDate,
	compatibilityFlags: ['nodejs_als'],
	observability,
	unsafe: keepDashboardSettings,
	// Background jobs (#160): one trigger that runs whatever is due, see src/lib/server/jobs/.
	// scripts/wrap-worker.mjs adds the handler to the worker.
	triggers: [triggers.scheduled({ schedule: '*/10 * * * *' })],
	env: {
		// Cache for the Drive archive index. The deploy creates the namespace on the first run and
		// keeps using the one the deployed Worker is bound to.
		CACHE: bindings.kv(),
		// The queue for read-modify-writes to the data (#156): saves from all Worker instances take
		// turns, so nobody's change lands between another's read and write. Free plan (SQLite-backed class);
		// it stores nothing. The class is exported by scripts/wrap-worker.mjs.
		SHEET_LOCK: bindings.durableObject({ worker: 'noten', exportName: 'SheetWriteLock' }),
		// The app's database: everything the orchestra maintains (#186) and what the app writes itself
		// (#161), like push subscriptions and which reminders went out. Free plan. To keep it in the EU, create it before the first deploy
		//   pnpm cf d1 create --name noten --jurisdiction eu
		// (without one, the deploy creates it for you, outside the EU).
		// The schema is in migrations/; the deploy workflow applies it, and so does the app on
		// first use.
		DB: bindings.d1({ name: 'noten' }),
		// The photo album's images (#66): one object per photo and size; the records are in D1. The
		// deploy creates the bucket on the first run, in the EU. R2 must be turned on for the
		// account once (dashboard → R2; 10 GB free); without the bucket the album says it isn't set
		// up.
		PHOTOS: bindings.r2({ jurisdiction: 'eu' }),
		ASSETS: bindings.assets(),
		...(featuresOn ? { FEATURES_ON: bindings.text(featuresOn) } : {})
	},
	// Was migration v1 (new_sqlite_classes) in wrangler.toml.
	exports: {
		SheetWriteLock: exports.durableObject({ storage: 'sqlite' })
	}
};

// Demo with invented sample data instead of Google, signed in as a demo user (#121).
// Locally: pnpm dev:demo. Deployed: pnpm build:demo && pnpm cf deploy --prebuilt (the mode is
// picked when building; a separate Worker, "noten-demo"; it needs no secrets). It runs without the
// KV cache, the sheet lock and the database, which it doesn't need, and without the cron trigger:
// nothing runs on its own in the demo; /einstellungen/status can start a job by hand. Its
// notifications stay off.
const demo = {
	name: 'noten-demo',
	compatibilityDate,
	compatibilityFlags: ['nodejs_als'],
	observability,
	unsafe: keepDashboardSettings,
	env: {
		ASSETS: bindings.assets(),
		DEMO: bindings.text('true'),
		ORCHESTRA_NAME: bindings.text('Musterorchester'),
		ORCHESTRA_SHORT_NAME: bindings.text('Muster'),
		ORCHESTRA_LOGO: bindings.text('/demo/musterorchester.svg'),
		ORCHESTRA_ACCENT: bindings.text('#2c5d8f')
	}
};
