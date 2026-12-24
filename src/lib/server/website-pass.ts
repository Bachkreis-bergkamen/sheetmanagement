import { authConfig } from './auth/index.ts';
import { signToken, verifyToken } from './auth/session.ts';

/**
 * The pass the live editor hands to the website's frame: a website still behind a preview password
 * lets an editor in with it. Signed and short-lived; the website asks whether it is good
 * (POST /api/website-texte), so it never needs the app's secret.
 */

const PURPOSE = 'website-editor';
const MINUTES = 10;

const secret = () => {
	const auth = authConfig();
	return auth.mode === 'on' ? auth.sessionSecret : '';
};

/** null where nobody signs in (the demo) and there is nothing to sign with. */
export async function editorPass(now = Date.now()): Promise<string | null> {
	const key = secret();
	return key ? signToken(PURPOSE, { exp: now + MINUTES * 60_000 }, key) : null;
}

export async function isEditorPass(pass: unknown, now = Date.now()): Promise<boolean> {
	const key = secret();
	if (!key || typeof pass !== 'string') return false;
	const data = await verifyToken<{ exp: number }>(PURPOSE, pass, key);
	return typeof data?.exp === 'number' && data.exp > now;
}
