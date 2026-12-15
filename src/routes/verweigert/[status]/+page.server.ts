import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import type { PageServerLoad } from './$types';

/**
 * The app's error page for a Seite the page registry refused (#lib/pages.ts, docs/adr/0001):
 * `handle` renders this in its place, at the refused address and with its status, so the error
 * shows inside the app as one a page's own load throws, and the refused Seite's load never runs.
 */
export const load: PageServerLoad = ({ params }) => {
	if (params.status === '403') error(403, t.messages.noRight);
	error(404, t.error.notFound);
};
