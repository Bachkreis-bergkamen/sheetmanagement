import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { splitNames } from '#lib/music/instrument-groups.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import { appendRecords, deleteRows, readTab } from '#lib/server/sheet-writes.ts';
import { change, field } from './change.ts';

/** Who plays from which part ("Instrumentgruppen"), edited on /admin. */

export const addGroup = (request: Request) =>
	change(async () => {
		const data = await request.formData();
		const part = field(data, 'part');
		const players = splitNames(String(data.get('players') ?? '').slice(0, 500));
		if (!part || !players.length) return t.admin.groupMissing;
		const table = await readTab('instrumentGroups');
		// The first own row replaces the presets, so they're copied in first and stay in effect.
		const defaults = table.rows.length
			? []
			: Object.entries(config.sharedParts ?? {}).map(([name, list]) => ({ part: name, players: list.join(', ') }));
		await appendRecords('instrumentGroups', table, [
			...defaults,
			{ part, players: players.join(', '), mutual: data.get('mutual') === 'on' ? 'TRUE' : 'FALSE', note: field(data, 'note') }
		]);
	});

export const removeGroup = (request: Request) =>
	change(async () => {
		const data = await request.formData();
		const row = Number(data.get('row'));
		const table = await readTab('instrumentGroups');
		// The row number plus the part name, so a row that moved in the meantime isn't deleted by mistake.
		const target = table.rows.find((r) => r.row === row && normalize(r.values.part) === normalize(field(data, 'part')));
		if (!target) return t.admin.groupGone;
		await deleteRows('instrumentGroups', table, [target.row]);
	});
