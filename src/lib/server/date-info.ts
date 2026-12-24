import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { dateInfoFromForm, type DateInfo } from '#lib/events/date-info.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';
import { MemoryDateInfoStore, SqlDateInfoStore, type DateInfoStore } from './date-info-store.ts';
import type { D1 } from './db/sql.ts';
import { requireRight } from './auth/index.ts';
import { isDemo } from './env.ts';
import { getLibrary } from './library.ts';
import { notSaved } from './not-saved.ts';
import { perDatabase } from './polls-store.ts';

/** "Gut zu wissen" of a date (#570): read for everyone who sees the date, written by those who plan. */

let demo: Promise<MemoryDateInfoStore> | null = null;
const sql = perDatabase((db) => new SqlDateInfoStore(db));

async function dateInfoStore(): Promise<DateInfoStore | null> {
	if (isDemo()) return (demo ??= demoInfo());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

/** Back to the sample info, with the rest of the demo. */
export function resetDemoDateInfo() {
	demo = null;
}

async function demoInfo() {
	const store = new MemoryDateInfoStore();
	await store.save('demo-herbstkonzert', {
		arrive: '16:15',
		meet: 'Bühneneingang, Hofseite',
		wear: 'Ganz in Schwarz, geschlossene Schuhe',
		bring: 'Notenständer für die Einspielprobe, etwas zu trinken'
	});
	await store.save('demo-probe-3', { bring: 'Bleistift, Dämpfer' });
	return store;
}

/** Every date's info by event id; empty when it can't be read, since the page works without it. */
export async function allDateInfo(): Promise<Map<string, DateInfo>> {
	try {
		return (await (await dateInfoStore())?.all()) ?? new Map();
	} catch (cause) {
		console.error('Reading what to know on the dates failed:', cause);
		return new Map();
	}
}

const mayWrite = (locals: App.Locals) => locals.access.rights.has('programme.bearbeiten') || locals.access.rights.has('termine.planen');

/** For the date's page: the info, and whether the viewer may change it; null when there is nothing to show. */
export async function eventDateInfo(event: Pick<ShownEvent, 'id' | 'past'>, locals: App.Locals) {
	const store = await dateInfoStore();
	if (!store) return null;
	const canEdit = mayWrite(locals) && !event.past;
	try {
		const info = await store.of(event.id);
		return info || canEdit ? { info, canEdit } : null;
	} catch (cause) {
		console.error('Reading what to know on a date failed:', cause);
		return null;
	}
}

export async function saveDateInfo(id: string, request: Request, locals: App.Locals) {
	// Either right will do; the refusal names the one for planning.
	if (!mayWrite(locals)) requireRight(locals, 'termine.planen');
	const library = await getLibrary();
	const event = library.schedule.ok ? library.schedule.byId.get(id) : undefined;
	const store = await dateInfoStore();
	if (!event || !store) return fail(404, { dateInfoError: t.dateInfo.failed });
	const checked = dateInfoFromForm(await request.formData());
	if ('problem' in checked) return fail(400, { dateInfoError: t.dateInfo.badTime });
	try {
		await store.save(event.id, checked.info);
	} catch (cause) {
		const { status, message } = notSaved('Saving what to know on a date', cause, t.dateInfo.failed);
		return fail(status, { dateInfoError: message });
	}
	return { dateInfoSaved: true };
}
