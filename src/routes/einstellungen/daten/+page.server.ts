import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { dataTabs, setUpData } from '#lib/server/data-setup.ts';
import { BackupFormatError, restoreFromBackup } from '#lib/server/data-transfer.ts';
import { getStore } from '#lib/server/db/index.ts';
import { features, isDemo } from '#lib/server/env.ts';
import { getAccessList, getRepertoire } from '#lib/server/repertoire.ts';

/**
 * The orchestra's data in D1 (#186): which tabs exist and adding the missing ones, the download,
 * and the restore from a backup. While sign-in is off anyone who can open the app can use it,
 * which is how a new deployment gets set up; once sign-in is on, it's for admins only.
 */

const message = (cause: unknown) => t.dataMove.failed(cause instanceof Error ? cause.message : String(cause));

/** Far more than one orchestra's data; a bigger file is something else. */
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

/** A real D1 database; the memory store would lose a restore on the next start. */
const hasD1 = () => getStore().kind === 'd1' || isDemo();

export const load: PageServerLoad = async () => {
	const tabs = await dataTabs(features());
	const [repertoire, access] = await Promise.all([getRepertoire(), getAccessList()]);
	return {
		hasD1: hasD1(),
		tabs: tabs.map(({ name, present, off }) => ({ name, present, off })),
		counts: repertoire.ok
			? {
					pieces: repertoire.repertoire.pieces.length,
					concerts: repertoire.repertoire.concerts.length,
					program: repertoire.repertoire.concerts.reduce((sum, concert) => sum + concert.program.length, 0)
				}
			: null,
		problems: [...(repertoire.ok ? repertoire.repertoire.problems : []), ...(access?.problems ?? [])]
	};
};

export const actions: Actions = {
	setup: async () => {
		try {
			const { createdTabs } = await setUpData({ features: features(), sharedParts: config.sharedParts });
			// The database's tables too (#161); normally the deploy did that already.
			const migrations = await getStore().migrate();
			// Read the new tabs right away, which also adds the pieces and concerts.
			await getRepertoire({ force: true });
			return { createdTabs, migrations };
		} catch (cause) {
			console.error('Setting up the data failed:', cause);
			return fail(500, { problem: message(cause) });
		}
	},
	restore: async ({ request }) => {
		if (!hasD1()) return fail(400, { problem: t.dataMove.noD1 });
		const file = (await request.formData()).get('backup');
		if (!(file instanceof File) || !file.size) return fail(400, { problem: t.dataMove.restoreNoFile });
		if (file.size > MAX_BACKUP_BYTES) return fail(400, { problem: t.dataMove.restoreTooLarge });
		try {
			const plan = await restoreFromBackup(JSON.parse(await file.text()));
			return { done: t.dataMove.restored(plan.rows, plan.tabs.length + plan.tables.length, plan.skipped.length) };
		} catch (cause) {
			if (cause instanceof SyntaxError || cause instanceof BackupFormatError) return fail(400, { problem: t.dataMove.restoreNotBackup });
			console.error('Restoring the backup failed:', cause);
			return fail(500, { problem: message(cause) });
		}
	}
};
