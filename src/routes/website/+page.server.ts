import { fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { editorPages, readChanges, resetText, saveText, saveTexts, TEXT_MAX, undoText, websiteUrl, type TextProblem } from '#lib/server/website-texts.ts';
import { editorPass } from '#lib/server/website-pass.ts';
import { confirmWanted, saveWanted, wantedForEditor } from '#lib/server/website-wanted.ts';
import { clearPlace, DESCRIPTION_MAX, placedPhotos, placePhoto, publicPhotos, type PhotoProblem } from '#lib/server/website-photos.ts';
import { websiteGaps } from '#lib/server/website-gaps.ts';
import { projectForEditor, saveProject } from '#lib/server/donation-project.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * The orchestra's website: its texts and photos, to change without touching its code, in the live
 * editor or as a list. All pages at once, so moving between them in the preview needs no request.
 */
export const load: PageServerLoad = async ({ locals }) => {
	/** What it still lacks about the concerts ahead (#640); null for those who don't plan them. */
	const [pages, concerts] = await Promise.all([editorPages(), websiteGaps(locals).catch(() => null)]);
	if (!pages) return { state: 'not-connected' as const, concerts };
	const [placed, choices, url, pass, wanted, project] = await Promise.all([placedPhotos(), publicPhotos(), websiteUrl(), editorPass(), wantedForEditor(), projectForEditor()]);
	const stamp = new Intl.DateTimeFormat(config.locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: config.timeZone });
	return {
		state: 'ready' as const,
		wanted,
		project,
		concerts,
		/** The website's address for the live editor's frame; null for one that doesn't say it. */
		site: url === null ? null : { url, src: `${url.replace(/\/+$/, '')}/${pass ? `?bearbeiten=${encodeURIComponent(pass)}` : ''}` },
		max: TEXT_MAX,
		pages: pages.map(({ id, title, texts, photos }) => ({
			id,
			title,
			changed: texts.filter((text) => text.changed).length,
			texts: texts.map(({ key, now, changed, at, canUndo, check }) => ({ key, now, changed, canUndo, check, at: at ? stamp.format(new Date(at)) : undefined })),
			photos: photos.map((place) => ({ ...place, now: placed[place.key] }))
		})),
		descriptionMax: DESCRIPTION_MAX,
		choices: choices.map(({ id, caption, credit, title }) => ({ id, caption, credit, album: title }))
	};
};

const refused = (key: string, problem: TextProblem | PhotoProblem) => fail(problem === 'gone' ? 409 : 400, { key, message: t.website.problems[problem] });

/** Runs one change and says for which text or place it worked or not. */
async function run(request: Request, work: (key: string, data: FormData) => Promise<TextProblem | PhotoProblem | null | void>) {
	const data = await request.formData();
	const key = String(data.get('key') ?? '');
	const problem = await work(key, data);
	return problem ? refused(key, problem) : { key, saved: true };
}

export const actions: Actions = {
	save: ({ request }) => run(request, (key, data) => saveText(key, String(data.get('de') ?? ''), String(data.get('en') ?? ''))),
	/** Everything changed in the live editor, in one go. */
	saveAll: async ({ request }) => {
		const changes = readChanges((await request.formData()).get('changes'));
		if (!changes) return refused('', 'gone');
		const failed = await saveTexts(changes);
		return failed ? refused(failed.key, failed.problem) : { key: '', saved: true };
	},
	undo: ({ request }) => run(request, undoText),
	reset: ({ request }) => run(request, resetText),
	photo: ({ request }) =>
		run(request, async (key, data) => {
			const field = (name: string) => String(data.get(name) ?? '');
			const known = (await editorPages())?.some((page) => page.photos.some((place) => place.key === key));
			return known ? placePhoto(key, field('photo'), { de: field('de'), en: field('en') }, field('focus')) : 'gone';
		}),
	clearPhoto: ({ request }) => run(request, clearPlace),
	/** The open seats the website asks for. */
	wanted: async ({ request }) => {
		await saveWanted((await request.formData()).getAll('seat').map(String));
		return { wantedSaved: true };
	},
	/** What the club collects money for. */
	project: async ({ request }) => saveProject(await request.formData()),
	confirmWanted: async () => {
		await confirmWanted();
		return { wantedSaved: true };
	}
};
