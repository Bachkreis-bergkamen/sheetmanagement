import { connectableAuth, connectedAccount } from '../connected-account.ts';
import { getStore } from '../db/index.ts';
import { DEFAULT_LOGO } from '#lib/branding.ts';
import { config } from '#lib/config/index.ts';
import { orchestra } from '../env.ts';
import { messageOf, recordError } from '../errors.ts';
import { accessToken, MailError, sendGmail, type MailMessage } from './gmail.ts';
import { mailHtml, type MailButton } from './html.ts';
import logo from './logo.png?inline';

/**
 * Email (#123): sign-in links and reminders, sent from the orchestra's Google account. An
 * admin connects the account once on /status (Google asks for "send email on your behalf",
 * nothing else); the refresh token is kept in the store, encrypted with SESSION_SECRET.
 * Without a connected account nothing is sent and push (#157) stays the only channel.
 */

export { MailError } from './gmail.ts';

export interface MailAccount {
	email: string;
	/** The app's address when it was connected; jobs run without a request, but their mails need links. */
	origin: string;
	connectedAt: string;
}

interface Stored extends MailAccount {
	refreshToken: string;
}

const KEY = 'mail-account';
/** The last sending failure, for /status; cleared by the next mail that goes out. */
const ERROR_KEY = 'mail-error';
/** Where the error log (#191) files mails that didn't go out. */
export const MAIL_PLACE = 'mail';
const account = connectedAccount<Stored>(KEY);
let token: { refreshToken: string; token: string; expiresAt: number } | undefined;

/** The connected account, without its token; null while none is connected. */
export async function mailAccount(): Promise<MailAccount | null> {
	const stored = await account.read();
	return stored ? { email: stored.email, origin: stored.origin, connectedAt: stored.connectedAt } : null;
}

export const mailReady = async () => !!(await account.read());

export async function connectMail(stored: Stored): Promise<void> {
	if (!connectableAuth()) throw new MailError('Sign-in is not set up');
	await account.save(stored);
	await getStore().setState(ERROR_KEY, '');
	token = undefined;
}

export async function disconnectMail(): Promise<void> {
	await account.clear();
	await getStore().setState(ERROR_KEY, '');
	token = undefined;
}

/** Why the last mail failed, if it did. */
export async function mailError(): Promise<string | null> {
	return (await getStore().getState(ERROR_KEY).catch(() => null)) || null;
}

/** Whether Google still lets the connected account send (#632): null when it does, or none is connected; else why not. */
export async function mailProblem(fetchImpl?: typeof fetch): Promise<string | null> {
	const auth = connectableAuth();
	const sender = await account.read();
	if (!auth || !sender) return null;
	try {
		// Asked anew, not taken from memory: a token already here works for an hour after Google ended the connection.
		token = { refreshToken: sender.refreshToken, ...(await accessToken(auth, sender.refreshToken, fetchImpl)) };
		if ((await mailError()) === 'revoked') await keepError('');
		return null;
	} catch (cause) {
		token = undefined;
		const why = failure(cause);
		// /status says so too, before the first mail fails.
		if (why === 'revoked') await keepError(why);
		return why;
	}
}

const keepError = (message: string) =>
	getStore()
		.setState(ERROR_KEY, message)
		.catch(() => {});
const failure = (cause: unknown) => (cause instanceof MailError && cause.revoked ? 'revoked' : messageOf(cause));

/** The mail in the orchestra's look (#630); undefined when that fails, and the plain text goes out alone. */
function dressed(subject: string, text: string, appOrigin: string, button?: MailButton): MailMessage['html'] {
	try {
		// The address the mail was asked for at; the stored one for mails without a button.
		const origin = button ? new URL(button.url).origin : appOrigin;
		const { name, colours, look, logo: own } = orchestra();
		// Only the built-in logo travels along; another one would have to be loaded from outside.
		const [, type, base64] = (own === DEFAULT_LOGO && /^data:([^;,]+);base64,(.+)$/.exec(logo)) || [];
		const images = base64 ? [{ cid: 'logo', type, base64 }] : [];
		return { body: mailHtml(subject, text, { name, colours, look, origin, lang: config.locale.slice(0, 2), logoCid: images[0]?.cid }, button), images };
	} catch (cause) {
		console.error('Drawing a mail failed:', cause);
		return undefined;
	}
}

/**
 * Sends one mail from the connected account, written as plain text and dressed in the orchestra's
 * look beside it; `button` names the text's one link that becomes a button. Returns whether it went out; a
 * failure is logged as an error and kept for /status, never thrown, so one bad address doesn't stop a job.
 */
export async function sendMail(to: string, subject: string, text: string, { replyTo, unsubscribe, attachment, button, fetchImpl }: Pick<MailMessage, 'replyTo' | 'unsubscribe' | 'attachment'> & { button?: MailButton; fetchImpl?: typeof fetch } = {}): Promise<boolean> {
	const auth = connectableAuth();
	const sender = await account.read();
	if (!auth || !sender) return false;
	try {
		if (!token || token.refreshToken !== sender.refreshToken || token.expiresAt - 120_000 < Date.now()) {
			token = { refreshToken: sender.refreshToken, ...(await accessToken(auth, sender.refreshToken, fetchImpl)) };
		}
		await sendGmail(token.token, { from: { name: orchestra().name, email: sender.email }, to, replyTo, unsubscribe, subject, text, html: dressed(subject, text, sender.origin, button), attachment }, fetchImpl);
		if (await mailError()) await getStore().setState(ERROR_KEY, '');
		return true;
	} catch (cause) {
		console.error('Sending a mail failed:', cause);
		token = undefined;
		await recordError({ source: 'server', place: MAIL_PLACE, message: messageOf(cause) });
		await keepError(failure(cause));
		return false;
	}
}
