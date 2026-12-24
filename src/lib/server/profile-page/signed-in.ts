import { redirect } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';

/** Who is changing their own profile; anyone not signed in goes to the sign-in page. */
export function signedIn(locals: App.Locals) {
	const user = locals.access.user;
	if (locals.auth === 'off' || !user) redirect(303, '/anmelden');
	return user;
}

/** Their address, as everything of a member's own is kept under it. */
export const signedInEmail = (locals: App.Locals) => normalizeEmail(signedIn(locals).email);
