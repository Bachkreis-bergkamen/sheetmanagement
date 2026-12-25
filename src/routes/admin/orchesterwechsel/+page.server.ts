import { switchOrchestra, switchPage, undoSwitch } from '#lib/server/admin/orchestra-switch.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => switchPage();

export const actions: Actions = {
	switch: ({ request }) => switchOrchestra(request),
	undo: () => undoSwitch()
};
