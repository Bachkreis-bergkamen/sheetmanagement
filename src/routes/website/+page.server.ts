import { fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { editorPages, resetText, saveText, TEXT_MAX, undoText, type TextProblem } from '#lib/server/website-texts.ts';
import type { Actions, PageServerLoad } from './$types';

/** The orchestra's website: its texts by page, to change without touching its code. */
export const load: PageServerLoad = async ({ url }) => {
	const pages = await editorPages();
	if (!pages) return { state: 'not-connected' as const };
	const page = pages.find((one) => one.id === url.searchParams.get('seite')) ?? pages[0];
	const stamp = new Intl.DateTimeFormat(config.locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: config.timeZone });
	return {
		state: 'ready' as const,
		max: TEXT_MAX,
		pages: pages.map(({ id, title, texts }) => ({ id, title, changed: texts.filter((text) => text.changed).length })),
		page: { id: page.id, title: page.title, texts: page.texts.map((text) => ({ ...text, at: text.at ? stamp.format(new Date(text.at)) : undefined })) }
	};
};

/** Runs one change and says for which text it worked or not. */
async function run(request: Request, work: (key: string, data: FormData) => Promise<TextProblem | null>) {
	const data = await request.formData();
	const key = String(data.get('key') ?? '');
	const problem = await work(key, data);
	return problem ? fail(problem === 'gone' ? 409 : 400, { key, message: t.website.problems[problem] }) : { key, saved: true };
}

export const actions: Actions = {
	save: ({ request }) => run(request, (key, data) => saveText(key, String(data.get('de') ?? ''), String(data.get('en') ?? ''))),
	undo: ({ request }) => run(request, undoText),
	reset: ({ request }) => run(request, resetText)
};
