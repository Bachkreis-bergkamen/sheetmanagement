import * as t from '#lib/i18n/texts.ts';
import { appEnv, orchestra } from './env.ts';

/** Who runs this deployment, for the privacy notice and terms of use. */
export function legalContact() {
	const env = appEnv();
	return {
		name: env.LEGAL_NAME?.trim() || orchestra().name,
		address: env.LEGAL_ADDRESS?.trim() || undefined,
		email: env.LEGAL_EMAIL?.trim() || undefined
	};
}
export type LegalContact = ReturnType<typeof legalContact>;

/**
 * The privacy notice or the terms, with who is responsible. Put together here, so the browser
 * gets the text as the page's data and no page carries it in its JavaScript.
 */
export function legalPage(kind: 'privacy' | 'terms') {
	const contact = legalContact();
	const { title, lead, sections } = t.legal[kind];
	return { contact, text: { title, lead: lead(contact), sections: sections(contact), updated: t.legal.updated } };
}
export type LegalText = ReturnType<typeof legalPage>['text'];
