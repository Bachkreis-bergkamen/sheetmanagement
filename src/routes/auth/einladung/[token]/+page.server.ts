import { fail, redirect } from '@sveltejs/kit';
import { memberAddresses, normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { commonInstruments, playableInstruments } from '#lib/music/my-parts.ts';
import { setPassword } from '#lib/server/auth/accounts.ts';
import { authConfig, startSession } from '#lib/server/auth/index.ts';
import { findInvite, markJoining, removeInvite } from '#lib/server/auth/invites.ts';
import { passwordProblem } from '#lib/server/auth/password.ts';
import { getStore } from '#lib/server/db/index.ts';
import { looksLikeEmail } from '#lib/server/mail/sign-in.ts';
import { readMemberForm, writable } from '#lib/server/members.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { appendRecords, deleteRows, readTab, refreshAfterWrite, SheetLayoutError, withSheetLock } from '#lib/server/sheet-writes.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * An invitation from an admin (see invites.ts): the new member fills in name, email, password
 * and instruments and is signed in. Opening the link only shows the form, so link previews in
 * chat apps don't use it up.
 */
export const load: PageServerLoad = async ({ params }) => {
	const auth = authConfig();
	if (auth.mode === 'off') redirect(303, '/');
	const invite = await findInvite(params.token).catch(() => null);
	return {
		valid: !!invite,
		instruments: playableInstruments(config),
		common: commonInstruments(config),
		orchestras: config.orchestras
	};
};

type Field = 'name' | 'email' | 'password';

export const actions: Actions = {
	default: async ({ params, request, cookies }) => {
		const auth = authConfig();
		if (auth.mode === 'off') redirect(303, '/');
		const invite = await findInvite(params.token).catch(() => null);
		if (!invite || !auth.sessionSecret) return fail(410, { invalid: true });

		const data = await request.formData();
		const email = normalizeEmail(String(data.get('email') ?? '').trim().slice(0, 200));
		const form = readMemberForm(data);
		// What was typed comes back, so nothing has to be entered twice; never the password.
		const typed = { name: String(data.get('name') ?? '').slice(0, 200), email };
		const problem = (field: Field, message: string) => fail(400, { ...typed, field, message });

		if ('problem' in form) return problem('name', form.problem);
		if (!form.values.name) return problem('name', t.invite.nameMissing);
		if (!looksLikeEmail(email)) return problem('email', t.admin.invalidEmail);
		const weak = passwordProblem(String(data.get('password') ?? ''), String(data.get('repeat') ?? ''));
		if (weak) return problem('password', t.password.problems[weak]);
		if (!form.values.instrument) return fail(400, { ...typed, field: 'instrument' as const, message: t.invite.instrumentMissing });

		let stamp: string;
		try {
			// In the sheet's turn, so a second click or a second person with the same link waits
			// and then finds it used, instead of both joining (#463).
			const joined = await withSheetLock(async () => {
				const current = await findInvite(params.token);
				if (!current) return 'used' as const;
				const [members, requests] = await Promise.all([readTab('members'), readTab('requests')]);
				const account = await getStore().accountOf(email);
				// Their row is in but the password isn't: an earlier try with this link failed halfway.
				const resuming = current.joining === email && !account && members.rows.some((row) => normalizeEmail(row.values.email) === email);
				// Someone already in signs in as before, and the link stays for whoever it's meant for.
				// That includes a member's other address and a bootstrap admin's: whoever has the link
				// must not take over a sign-in that isn't theirs (#460).
				const taken = memberAddresses(members.rows.map((row) => row.values)).has(email) || auth.bootstrapAdmins.includes(email) || !!account;
				if (taken && !resuming) return 'exists' as const;
				if (!resuming) {
					await markJoining(current.id, email);
					await appendRecords('members', members, [writable(members, { ...form.values, email, groups: current.groups })]);
				}
				// A request they sent before is answered now.
				const asked = requests.rows.filter((row) => normalizeEmail(row.values.email) === email).map((row) => row.row);
				if (asked.length) await deleteRows('requests', requests, asked);
				const stamp = await setPassword(email, String(data.get('password')));
				await removeInvite(current.id);
				return { stamp };
			});
			if (joined === 'used') return fail(410, { invalid: true });
			if (joined === 'exists') return fail(409, { ...typed, field: 'email' as const, message: t.invite.exists, exists: true });
			stamp = joined.stamp;
			await refreshAfterWrite();
		} catch (error) {
			if (error instanceof SheetLayoutError) return fail(409, { ...typed, field: null, message: error.message });
			const { status, message } = notSaved('Joining with an invitation', error, t.invite.joinFailed);
			return fail(status, { ...typed, field: null, message });
		}
		await startSession(cookies, auth.sessionSecret, { email, name: form.values.name, pw: stamp });
		redirect(303, '/meine-noten');
	}
};
