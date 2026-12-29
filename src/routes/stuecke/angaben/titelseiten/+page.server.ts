import { formText } from '#lib/server/feedback.ts';
import { remarkDone, titlePagesEnabled, titlePagesPage } from '#lib/server/title-pages.ts';
import type { Actions, PageServerLoad } from './$types';

/** Composers and arrangers an assistant reads from the notes, with its remarks to check. */
export const load: PageServerLoad = async () => ({ enabled: titlePagesEnabled(), ...(await titlePagesPage()) });

export const actions: Actions = {
	done: async ({ request }) => {
		await remarkDone(formText(await request.formData(), 'id', 200));
		return { ok: true };
	}
};
