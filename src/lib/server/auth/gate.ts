import type { Access } from '#lib/access/access.ts';
import { parentMayOpen } from '#lib/pages.ts';

/**
 * Who may get past `handle` while sign-in is on (GHSA-j5xv-r2gr-2rpm). Reads are checked here
 * too, not only in the root layout's load: a data request can skip that load
 * (`x-sveltekit-invalidated`), and endpoints never run it.
 *
 * "pass", or where to send the person and the status for answers that can't be a redirect.
 */
export type Gate = { pass: true } | { pass: false; status: 401 | 403 | 503; location: string | null };

export function gate(access: Access, path: string, search: string): Gate {
	if (!access.user) return { pass: false, status: 401, location: `/anmelden?weiter=${encodeURIComponent(path + search)}` };
	if (access.unavailable) return { pass: false, status: 503, location: null };
	if (!access.member) return { pass: false, status: 403, location: '/zugang' };
	// A parent account has its own area and nothing else.
	if (access.parent?.only && !parentMayOpen(path)) return { pass: false, status: 403, location: '/eltern' };
	return { pass: true };
}
