import type { BrandColours, Look } from '#lib/branding.ts';

/**
 * The orchestra's look for its mails (#630), made from the plain text every mail is written as:
 * that text stays the mail's first part, complete, so nothing depends on this one. Paragraphs stay
 * paragraphs, the mail's own link becomes a button, "Ich komme: https://…" a small one, and what
 * follows "-- " goes under the card. Nothing is loaded from elsewhere: the logo travels in the mail,
 * the fonts are the reader's own, and there's no tracking.
 *
 * Tables and styles in the tags, because Outlook and Gmail ignore most of the rest. The style
 * block only adds the dark scheme, for the programs that read it.
 */

/** The mail's one main action: the line in the text with its address becomes this button. */
export interface MailButton {
	label: string;
	url: string;
	/** The words over the address in the text, which the button makes needless. */
	lead?: string;
}

export interface MailLook {
	name: string;
	colours: Pick<BrandColours, 'dark' | 'ink'>;
	look: Look;
	/** The logo travels along under this id; without one the name stands alone. */
	logoCid?: string;
	/** The app's address: only links into it are dressed up, never one a visitor wrote. */
	origin: string;
	lang: string;
}

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const FONT = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

const insideApp = (url: string, origin: string) => URL.canParse(url) && new URL(url).origin === origin;

/** Plain words, with the app's own addresses as links; any other stays text. */
const linked = (text: string, { origin }: MailLook) =>
	text
		.split(/(https?:\/\/\S+)/)
		.map((part) => (insideApp(part, origin) ? `<a href="${escapeHtml(part)}" style="color:inherit;">${escapeHtml(part)}</a>` : escapeHtml(part)))
		.join('');

/** One line of the text: plain words, or "Ich komme: https://…" as a link with those words. */
function line(text: string, look: MailLook): string {
	const [, label, url] = /^([^:\n]{1,60}): (https?:\/\/\S+)$/.exec(text) ?? [];
	if (label && insideApp(url, look.origin)) return `<a href="${escapeHtml(url)}" class="link" style="display:inline-block;margin:4px 8px 4px 0;padding:9px 16px;border:1px solid #c9c4b8;border-radius:999px;color:#1c1b19;font-weight:600;text-decoration:none;">${escapeHtml(label)}</a>`;
	return linked(text, look);
}

/** Lines under each other; links that became small buttons stand beside each other. */
function paragraph(text: string, look: MailLook): string {
	const lines = text.split('\n').map((each) => line(each, look));
	const html = lines.reduce((all, each, i) => all + (i ? (each.startsWith('<a ') && lines[i - 1].startsWith('<a ') ? '' : '<br>') : '') + each, '');
	return `<p style="margin:0 0 16px;overflow-wrap:anywhere;">${html}</p>`;
}

function buttonHtml({ label, url }: MailButton, { colours }: MailLook): string {
	const href = escapeHtml(url);
	return [
		'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 12px;"><tr>',
		`<td bgcolor="${colours.dark}" style="border-radius:999px;background:${colours.dark};">`,
		`<a href="${href}" style="display:inline-block;padding:13px 26px;${FONT}font-size:16px;font-weight:700;color:${colours.ink};text-decoration:none;">${escapeHtml(label)}</a>`,
		'</td></tr></table>',
		// The address too, for whoever would rather see or copy it.
		`<p class="muted" style="margin:0 0 20px;font-size:12px;line-height:1.5;color:#6a665d;word-break:break-all;">${href}</p>`
	].join('');
}

/** The mail as HTML, from its subject and its plain text. */
export function mailHtml(subject: string, text: string, look: MailLook, button?: MailButton): string {
	const [body, ...after] = text.replace(/\r\n/g, '\n').split('\n-- \n');
	const footer = after.join('\n').trim();
	const own = button && insideApp(button.url, look.origin) ? button : undefined;
	const blocks: string[] = [];
	for (const block of body.split(/\n{2,}/).filter((each) => each.trim())) {
		const lines = block.split('\n');
		const at = own ? lines.indexOf(own.url) : -1;
		if (!own || at < 0) {
			blocks.push(paragraph(block, look));
			continue;
		}
		const before = lines.slice(0, at).filter((each) => each !== own.lead);
		if (before.length) blocks.push(paragraph(before.join('\n'), look));
		blocks.push(buttonHtml(own, look));
		if (at + 1 < lines.length) blocks.push(paragraph(lines.slice(at + 1).join('\n'), look));
	}
	const { colours } = look;
	const heading = look.look === 'plain' ? "font-family:Georgia,'Times New Roman',serif;font-weight:700;" : `${FONT}font-weight:800;`;
	const logo = look.logoCid ? `<td width="56" style="padding-right:14px;"><img src="cid:${look.logoCid}" width="56" height="56" alt="" style="display:block;border:0;"></td>` : '';
	return `<!DOCTYPE html>
<html lang="${look.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(subject)}</title>
<style>
@media (prefers-color-scheme: dark) {
.page { background: #0b0b0a !important; }
.card { background: #171614 !important; color: #f2eee4 !important; }
.card h1, .link { color: #f2eee4 !important; }
.link { border-color: #4a463d !important; }
.muted { color: #aaa498 !important; }
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#f4f3ef;">
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f3ef;"><tr><td align="center" style="padding:20px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td bgcolor="${colours.ink}" style="padding:18px 24px;border-radius:16px 16px 0 0;background:${colours.ink};">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${logo}<td style="${heading}font-size:20px;line-height:1.2;color:${colours.dark};">${escapeHtml(look.name)}</td></tr></table>
</td></tr>
<tr><td class="card" style="padding:26px 24px 12px;border-radius:0 0 16px 16px;background:#ffffff;color:#1c1b19;${FONT}font-size:16px;line-height:1.55;">
<h1 style="margin:0 0 18px;${heading}font-size:22px;line-height:1.25;color:#1c1b19;">${escapeHtml(subject)}</h1>
${blocks.join('\n')}
</td></tr>
<tr><td class="muted" style="padding:16px 24px;${FONT}font-size:12px;line-height:1.5;color:#6a665d;word-break:break-word;">${(footer || look.name).split('\n').map((each) => linked(each, look)).join('<br>')}</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
