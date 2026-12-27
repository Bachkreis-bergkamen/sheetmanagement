import type { FlexTable, OrchestraConfig } from '#lib/config/index.ts';
import { flexChanges, parseVoices, withFlexSettings, writeVoices, type FlexSettings } from './flex-tables.ts';
import { instrumentLabel } from './instrument-label.ts';
import { playableInstruments } from './my-parts.ts';

/** The table "Wer spielt welche Stimme" as the settings page shows it and sends it back. */

export interface FlexRow {
	/** As the table names them: "Geige 2", "Viola". */
	player: string;
	/** As the app says it: "Geige 2", "Bratsche". */
	label: string;
	/** What was chosen here, "" where the table above decides. */
	key: string;
	voices: string;
	/** The table above: the preset's, or for one orchestra the one for all. Empty for a player only added here. */
	aboveKey: string;
	aboveVoices: string;
}

export interface FlexScope {
	/** "" for all orchestras. */
	orchestra: string;
	rows: FlexRow[];
}

export interface FlexRowForm {
	player: string;
	key: string;
	voices: string;
}

const baseOf = (player: string) => player.replace(/ \d+$/, '');
const playerLabel = (player: string) => instrumentLabel(baseOf(player)) + player.slice(baseOf(player).length);

/** The keys to choose from: those the table uses, C first. */
export const flexKeysOf = (config: OrchestraConfig) => ['C', ...new Set(Object.values(config.flexVoices ?? {}).map((rule) => rule.key).filter((key) => key !== 'C'))];

/** The table changes are made to: the preset's for all orchestras, the one for all for a single one. */
const aboveOf = (orchestra: string, config: OrchestraConfig, stored: FlexSettings): FlexTable =>
	(orchestra ? withFlexSettings(config, { all: stored.all }) : config).flexVoices ?? {};

/** A table for all, and one per orchestra where there are several. */
export function flexScopes(config: OrchestraConfig, stored: FlexSettings): FlexScope[] {
	const scopes = ['', ...(config.orchestras.length > 1 ? config.orchestras : [])];
	return scopes.map((orchestra) => {
		const above = aboveOf(orchestra, config, stored);
		const own = flexChanges(ownOf(orchestra, stored), above);
		return {
			orchestra,
			rows: [...new Set([...Object.keys(above), ...Object.keys(own)])].map((player) => {
				const [rule, base] = [own[player], above[player]];
				return {
					player,
					label: playerLabel(player),
					key: rule && rule.key !== base?.key ? rule.key : '',
					voices: rule && String(rule.voices) !== String(base?.voices) ? writeVoices(rule.voices) : '',
					aboveKey: base?.key ?? '',
					aboveVoices: base ? writeVoices(base.voices) : ''
				};
			})
		};
	});
}

const ownOf = (orchestra: string, stored: FlexSettings): FlexTable =>
	(orchestra ? Object.entries(stored.of ?? {}).find(([name]) => name.toLowerCase() === orchestra.toLowerCase())?.[1] : stored.all) ?? {};

/** Instruments without a line in the preset's table, for adding one. */
export function addableInstruments(config: OrchestraConfig): { value: string; label: string }[] {
	const known = new Set(Object.keys(config.flexVoices ?? {}).map(baseOf));
	return playableInstruments(config)
		.filter((name) => !known.has(name))
		.map((name) => ({ value: name, label: instrumentLabel(name) }));
}

/** The whole table the form describes, with the one above it; or the first player whose voices can't be read. */
export function flexFromForm(rows: FlexRowForm[], orchestra: string, config: OrchestraConfig, stored: FlexSettings): { table: FlexTable; above: FlexTable } | { invalid: string } {
	const above = aboveOf(orchestra, config, stored);
	const keys = flexKeysOf(config);
	const known = new Set([...Object.keys(above), ...addableInstruments(config).map((instrument) => instrument.value)]);
	const table: FlexTable = {};
	for (const { player, key, voices } of rows) {
		if (!known.has(player)) continue;
		const base = above[player];
		const chosen = voices.trim() ? parseVoices(voices) : (base?.voices ?? []);
		if (!chosen) return { invalid: playerLabel(player) };
		table[player] = { key: keys.includes(key) ? key : (base?.key ?? 'C'), voices: chosen };
	}
	return { table, above };
}
