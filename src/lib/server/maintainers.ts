import { parseEmailList } from '#lib/access/access.ts';
import { authConfig } from './auth/index.ts';
import { appEnv } from './env.ts';

/**
 * Who hears about errors and broken connections: the developers and maintainers in
 * MAINTAINERS, else the bootstrap admins. Never everyone who manages members: the
 * conductor and the board can't fix a stack trace and shouldn't get mail about one.
 */
export function maintainers(): string[] {
	const listed = parseEmailList(appEnv().MAINTAINERS);
	if (listed.length) return [...new Set(listed)];
	const auth = authConfig();
	return auth.mode === 'on' ? auth.bootstrapAdmins : [];
}
