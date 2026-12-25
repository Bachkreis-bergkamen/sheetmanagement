import type { everywhere as de } from '../de/everywhere.ts';

/** Signing out on every device (#637): on /profil/anmeldung and on a member's entry in /admin. */
export const everywhere: typeof de = {
	title: 'Sign out on all devices',
	lead: 'If you lost a phone or stayed signed in somewhere: every other device then has to sign in again. You stay signed in here.',
	also: 'Connected apps lose their access, and the other devices get no more notifications.',
	link: 'Your access link stays valid. If the lost device had it, renew it above too.',
	confirm: 'Sign out on all other devices? Connected apps lose their access too.',
	done: 'Done. Every other device has to sign in again.',
	failed: 'That didn’t work just now. Please try again.',
	adminHint: 'After a lost phone, for example. Also ends connected apps and notifications. The access link stays valid until you renew or block it.',
	adminConfirm: (name) => `Sign ${name} out on all devices? Connected apps and notifications end too.`,
	adminDone: (name) => `${name} is signed out on all devices.`
};
