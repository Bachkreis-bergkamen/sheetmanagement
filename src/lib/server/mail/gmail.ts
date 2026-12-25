/**
 * Sending email through the Gmail API with plain fetch (#123): the orchestra's own Google
 * account sends, with a refresh token for the gmail.send scope only. Free, and mail from a
 * real Gmail or Workspace address stays out of spam without a domain of our own.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

export class MailError extends Error {
	constructor(
		message: string,
		/** Google took the permission back (revoked, password changed, app in testing for 7 days): connect again. */
		readonly revoked = false
	) {
		super(message);
		this.name = 'MailError';
	}
}

/** A picture inside the mail, shown by the HTML as "cid:<cid>"; never loaded from outside. */
export interface InlineImage {
	cid: string;
	type: string;
	base64: string;
}

export interface MailMessage {
	from: { name: string; email: string };
	to: string;
	/** Where answers go, when not to the sending account: a visitor who wrote through the website. */
	replyTo?: string;
	/** For mail to people who asked for it: where they leave, which mail programs offer beside the sender. */
	unsubscribe?: string;
	subject: string;
	/** One file, already in base64. */
	attachment?: { name: string; type: string; base64: string };
	/** Plain text; links on lines of their own, so every mail program makes them clickable. Always complete. */
	text: string;
	/** The same mail in the orchestra's look (html.ts), for the programs that show it. */
	html?: { body: string; images: InlineImage[] };
}

const encoder = new TextEncoder();

function base64(text: string): string {
	let binary = '';
	for (const byte of encoder.encode(text)) binary += String.fromCharCode(byte);
	return btoa(binary);
}

const base64url = (text: string) => base64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A header value: plain ASCII as it is, anything else as an RFC 2047 encoded word. */
export function encodeHeader(value: string): string {
	const clean = value.replace(/[\r\n]+/g, ' ');
	return /^[\x20-\x7e]*$/.test(clean) ? clean : `=?UTF-8?B?${base64(clean)}?=`;
}

/** "Name" <address>, with the name quoted or encoded. */
function mailbox(name: string, email: string): string {
	const safe = name.replace(/[\r\n"\\]+/g, ' ').trim();
	if (!safe) return `<${email}>`;
	return /^[\x20-\x7e]*$/.test(safe) ? `"${safe}" <${email}>` : `${encodeHeader(safe)} <${email}>`;
}

/** The message as Gmail wants it: RFC 5322 with CRLF, the body in base64. */
export function buildMessage(message: MailMessage): string {
	if ([message.to, message.from.email, message.replyTo ?? ''].some((address) => /[\r\n<>,]/.test(address))) throw new MailError('Invalid address');
	const { attachment, html, unsubscribe } = message;
	if (unsubscribe && !/^https?:\/\/[^\s<>]+$/.test(unsubscribe)) throw new MailError('Invalid address');
	if (attachment && (!/^[\w.-]+$/.test(attachment.name) || !isMedia(attachment))) throw new MailError('Invalid attachment');
	if (html?.images.some((image) => !/^[\w.-]+$/.test(image.cid) || !isMedia(image))) throw new MailError('Invalid image');
	const written = textPart('plain', message.text);
	// The last one is the best: a program shows the last it can (RFC 2046), so plain text comes first.
	const both = html
		? multipart('alternative', [written, html.images.length ? multipart('related', [textPart('html', html.body), ...html.images.map(imagePart)]) : textPart('html', html.body)])
		: written;
	const content = attachment
		? multipart('mixed', [
				both,
				[`Content-Type: ${attachment.type}`, `Content-Disposition: attachment; filename="${attachment.name}"`, 'Content-Transfer-Encoding: base64', '', wrapped(attachment.base64)]
			])
		: both;
	return [
		`From: ${mailbox(message.from.name, message.from.email)}`,
		`To: ${message.to}`,
		...(message.replyTo ? [`Reply-To: ${message.replyTo}`] : []),
		...(unsubscribe ? [`List-Unsubscribe: <${unsubscribe}>`] : []),
		`Subject: ${encodeHeader(message.subject)}`,
		'MIME-Version: 1.0',
		// Reminders shouldn't trigger out-of-office replies to the orchestra's account.
		'Auto-Submitted: auto-generated',
		...content
	].join('\r\n');
}

/** One part of a message, or all of it: its headers, an empty line, its content. */
type Part = string[];

const wrapped = (encoded: string) => encoded.replace(/.{76}/g, '$&\r\n');
const isMedia = ({ type, base64 }: { type: string; base64: string }) => /^[\w.+-]+\/[\w.+-]+$/.test(type) && /^[A-Za-z0-9+/]+={0,2}$/.test(base64);

const textPart = (kind: 'plain' | 'html', text: string): Part => [
	`Content-Type: text/${kind}; charset=UTF-8`,
	'Content-Transfer-Encoding: base64',
	'',
	wrapped(base64(text.replace(/\r?\n/g, '\r\n')))
];

const imagePart = ({ cid, type, base64: data }: InlineImage): Part => [`Content-Type: ${type}`, `Content-ID: <${cid}>`, 'Content-Disposition: inline', 'Content-Transfer-Encoding: base64', '', wrapped(data)];

function multipart(kind: 'mixed' | 'alternative' | 'related', parts: Part[]): Part {
	// Not in base64's alphabet, so it can't appear in any part.
	const boundary = `=_${crypto.randomUUID()}`;
	return [`Content-Type: multipart/${kind}; boundary="${boundary}"`, '', ...parts.flatMap((part) => [`--${boundary}`, ...part]), `--${boundary}--`, ''];
}

export interface MailClient {
	clientId: string;
	clientSecret: string;
}

/** A fresh access token for the account behind the refresh token. */
export async function accessToken(
	client: MailClient,
	refreshToken: string,
	fetchImpl: typeof fetch = (input, init) => fetch(input, init)
): Promise<{ token: string; expiresAt: number }> {
	const response = await fetchImpl(TOKEN_URL, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			client_id: client.clientId,
			client_secret: client.clientSecret,
			refresh_token: refreshToken,
			grant_type: 'refresh_token'
		}),
		signal: AbortSignal.timeout(10_000)
	});
	const body = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
	if (!response.ok || !body.access_token) {
		throw new MailError(`Google token (${response.status}): ${body.error_description ?? body.error ?? 'no token'}`, body.error === 'invalid_grant');
	}
	return { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
}

export async function sendGmail(token: string, message: MailMessage, fetchImpl: typeof fetch = (input, init) => fetch(input, init)): Promise<void> {
	const response = await fetchImpl(SEND_URL, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ raw: base64url(buildMessage(message)) }),
		signal: AbortSignal.timeout(15_000)
	});
	if (!response.ok) {
		const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
		throw new MailError(`Gmail (${response.status}): ${body.error?.message ?? 'not sent'}`, response.status === 401 || response.status === 403);
	}
}

/** The account's refresh token and address, from the code Google sends back after consent. */
export async function exchangeMailCode(
	client: MailClient & { redirectUri: string },
	code: string,
	fetchImpl: typeof fetch = (input, init) => fetch(input, init)
): Promise<{ refreshToken: string; idToken: string; scope: string }> {
	const response = await fetchImpl(TOKEN_URL, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			code,
			client_id: client.clientId,
			client_secret: client.clientSecret,
			redirect_uri: client.redirectUri,
			grant_type: 'authorization_code'
		}),
		signal: AbortSignal.timeout(10_000)
	});
	const body = (await response.json().catch(() => ({}))) as { refresh_token?: string; id_token?: string; scope?: string; error?: string; error_description?: string };
	if (!response.ok || !body.id_token) throw new MailError(body.error_description ?? body.error ?? `Token request failed (${response.status})`);
	if (!body.refresh_token) throw new MailError('Google sent no refresh token');
	return { refreshToken: body.refresh_token, idToken: body.id_token, scope: body.scope ?? '' };
}
