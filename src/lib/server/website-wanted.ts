import { config } from '#lib/config/index.ts';
import { instrumentLabel } from '#lib/music/instrument-label.ts';
import { readState, recordIn, stringsIn, writeState } from './app-state.ts';

/**
 * "Gerade suchen wir besonders": the open seats the orchestra's website asks for. Editors tick them; nothing
 * is worked out from the member list, and nothing appears by itself.
 */

/** Bumped when a field changes meaning or goes away; new fields don't bump it. */
export const WANTED_VERSION = 1;

interface Wanted {
	/** Instrument names of the config by orchestra, both in the config's order. */
	seats: Record<string, string[]>;
	/** When someone last said this is so: "2026-12-24". */
	confirmed: string;
}

const KEY = 'website-wanted';
/** After three months the page asks whether it still holds. */
const ASK_AFTER_DAYS = 90;

/** What can be ticked: the usual instruments, not the score. */
export const wantable = (): string[] => config.instruments.filter((instrument) => instrument.common && instrument.family !== 'partitur').map(({ name }) => name);

const day = (now: number) => new Date(now).toISOString().slice(0, 10);

const stored = () =>
	readState(KEY, (value): Wanted => {
		const { seats, confirmed } = recordIn<unknown>(value);
		const known = wantable();
		const ticked = recordIn<unknown>(seats);
		return {
			// An orchestra or instrument that left the config is no longer looked for.
			seats: Object.fromEntries(
				config.orchestras.flatMap((orchestra) => {
					const names = stringsIn(ticked[orchestra]);
					const kept = known.filter((name) => names.includes(name));
					return kept.length ? [[orchestra, kept]] : [];
				})
			),
			confirmed: typeof confirmed === 'string' ? confirmed : ''
		};
	});

/** For the editor's page. */
export async function wantedForEditor(now = Date.now()) {
	const { seats, confirmed } = await stored();
	const age = (Date.parse(day(now)) - Date.parse(confirmed)) / 86_400_000;
	return {
		orchestras: config.orchestras.map((orchestra) => ({
			orchestra,
			instruments: wantable().map((name) => ({ name, label: instrumentLabel(name), on: seats[orchestra]?.includes(name) ?? false }))
		})),
		/** Nobody has looked at it for a long time. */
		ask: Object.keys(seats).length > 0 && !(age < ASK_AFTER_DAYS)
	};
}

/** What the website shows, per orchestra in the config's order; in the words the app uses for them ("Bratsche"). */
export async function wantedForWebsite(): Promise<{ orchestra: string; instrument: string }[]> {
	const { seats } = await stored();
	return Object.entries(seats).flatMap(([orchestra, names]) => names.map((name) => ({ orchestra, instrument: instrumentLabel(name) })));
}

/** The form's ticks, "EO:Viola" each. */
export async function saveWanted(ticks: string[], now = Date.now()): Promise<void> {
	const seats: Wanted['seats'] = {};
	for (const orchestra of config.orchestras) {
		const names = wantable().filter((name) => ticks.includes(`${orchestra}:${name}`));
		if (names.length) seats[orchestra] = names;
	}
	await writeState(KEY, { seats, confirmed: day(now) } satisfies Wanted);
}

/** It still holds: asks again in three months. */
export async function confirmWanted(now = Date.now()): Promise<void> {
	await writeState(KEY, { ...(await stored()), confirmed: day(now) } satisfies Wanted);
}
