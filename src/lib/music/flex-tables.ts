import type { FlexTable, OrchestraConfig } from '#lib/config/index.ts';
import { splitList } from '#lib/repertoire/lists.ts';

/**
 * The table "Wer spielt welche Stimme" as an admin changes it on /einstellungen: one for all
 * orchestras, and for each one what differs there. Kept as text in the "Einstellungen" tab, a
 * line per player: "Geige 2 = C 2, 3". Only what differs from the table above it is kept, so a
 * later change for all still reaches every orchestra that didn't choose otherwise.
 */

export const MAX_VOICE = 9;

const LINE = /^(.+?)\s*=\s*(\S+)(?:\s+([\d,\s]+|–|-))?$/;

/** "2, 3" → [2, 3]; "–" → []: plays none. Undefined for anything else. */
export function parseVoices(text: string): number[] | undefined {
	const trimmed = text.trim();
	if (/^[–-]$/.test(trimmed)) return [];
	const voices = trimmed.split(/[\s,;]+/).filter(Boolean).map(Number);
	const valid = voices.length > 0 && voices.every((voice) => Number.isInteger(voice) && voice >= 1 && voice <= MAX_VOICE);
	return valid ? [...new Set(voices)] : undefined;
}

export const writeVoices = (voices: number[]) => (voices.length ? voices.join(', ') : '–');

export const readFlexTable = (text: string): FlexTable =>
	Object.fromEntries(
		text.split(/[;\n]/).flatMap((line) => {
			const found = LINE.exec(line.trim());
			const voices = found && parseVoices(found[3] ?? '–');
			return found && voices ? [[found[1], { key: found[2], voices }]] : [];
		})
	);

export const writeFlexTable = (table: FlexTable) => Object.entries(table).map(([player, { key, voices }]) => `${player} = ${key} ${writeVoices(voices)}`).join('\n');

const sameRule = (a: FlexTable[string] | undefined, b: FlexTable[string] | undefined) => a?.key === b?.key && String(a?.voices) === String(b?.voices);

/** What of `table` differs from the one above it. A player only added here and playing nothing needs no line. */
export const flexChanges = (table: FlexTable, above: FlexTable): FlexTable =>
	Object.fromEntries(Object.entries(table).filter(([player, rule]) => (above[player] ? !sameRule(rule, above[player]) : rule.voices.length > 0)));

/** The changes an admin saved: for all orchestras, and by orchestra. */
export interface FlexSettings {
	all?: FlexTable;
	of?: Record<string, FlexTable>;
}

/** The config with these changes on top of the preset's table. */
export function withFlexSettings(config: OrchestraConfig, { all = {}, of = {} }: FlexSettings): OrchestraConfig {
	const changed = Object.entries(of).filter(([, table]) => Object.keys(table).length);
	if (!Object.keys(all).length && !changed.length) return config;
	const flexVoices = { ...config.flexVoices, ...all };
	return { ...config, flexVoices, flexVoicesOf: Object.fromEntries(changed.map(([name, table]) => [name, { ...flexVoices, ...table }])) };
}

/**
 * The config as it holds for one player: with the table of the orchestra they play in here. That
 * is the one of the piece's or concert's orchestras ("EO, A") that is also theirs, else the
 * first of the piece's, else their first. Without a table of its own, the one for all.
 */
export function forOrchestra(config: OrchestraConfig, playing: string | undefined, own: readonly string[] = []): OrchestraConfig {
	const tables = config.flexVoicesOf;
	if (!tables) return config;
	const named = splitList(playing);
	const theirs = named.filter((name) => own.some((other) => same(name, other)));
	const orchestra = theirs[0] ?? named[0] ?? own[0];
	const table = Object.entries(tables).find(([name]) => orchestra && same(name, orchestra))?.[1];
	return table ? { ...config, flexVoices: table } : config;
}

/** The config for each of a member's orchestras; naming none, they play in all of them. For "is this one of theirs at all?". */
export const forEachOrchestra = (config: OrchestraConfig, own: readonly string[]): OrchestraConfig[] =>
	config.flexVoicesOf ? [...new Set((own.length ? own : config.orchestras).map((name) => forOrchestra(config, name)))] : [config];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
