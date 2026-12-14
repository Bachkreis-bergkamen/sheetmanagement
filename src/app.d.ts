// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Access } from '#lib/access/access.ts';
import type { AppAccess } from '#lib/server/oauth/member.ts';
import type { Reads } from '#lib/server/timing.ts';

declare global {
	/** The version in package.json, set by Vite at build time. */
	const __APP_VERSION__: string;
	/** The commit the build was made from, or empty without git (#206). */
	const __APP_COMMIT__: string;
	/** The app's language, from APP_LANGUAGE at build time (#124). */
	const __LANGUAGE__: 'de' | 'en';

	namespace App {
		// interface Error {}
		interface Locals {
			/** Whether Google sign-in is configured; see authConfig(). */
			auth: 'on' | 'off';
			access: Access;
			/** An app acting for the member with an OAuth bearer token (docs/wiki/API.md), instead of a session. */
			app?: AppAccess;
			/** How long each timed read of this request's loads took (#187); see timing.ts. */
			reads?: Reads;
		}
		// interface PageData {}
		// interface PageState {}
	}
}

export {};
