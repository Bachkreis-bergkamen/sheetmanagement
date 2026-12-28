import { config, type Instrument } from '#lib/config/index.ts';

/**
 * Instruments as the app shows them. The config's names are the file names' words
 * ("Viola"); an instrument can have its own label for the screen ("Bratsche"), so the strings
 * read Geige · Bratsche · Cello while the naming convention stays as it is.
 */

// Built again when a deployment's own labels replace the instruments (#143).
const built = new WeakMap<readonly Instrument[], Map<string, string>>();
function labels(): Map<string, string> {
	let map = built.get(config.instruments);
	if (!map) {
		map = new Map(config.instruments.flatMap((instrument) => (instrument.label ? [[instrument.name, instrument.label] as const] : [])));
		built.set(config.instruments, map);
	}
	return map;
}

/** "Viola" → "Bratsche"; names without a label stay as they are. */
export const instrumentLabel = (name: string) => labels().get(name) ?? name;

/** Whether it is the word for a numbered voice ("Stimme") rather than an instrument. */
export const isVoiceName = (name: string) => config.instruments.some((instrument) => instrument.voice && instrument.name === name);

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Labels, and every longer spelling that contains one ("Bass Drum", "Bass Voice"), longest first.
const patterns = new WeakMap<readonly Instrument[], RegExp>();
function shownWords(): RegExp {
	let pattern = patterns.get(config.instruments);
	if (!pattern) {
		const shown = [...labels().values()];
		const longer = config.instruments.flatMap(({ name, aliases = [] }) => [name, ...aliases]).filter((word) => shown.some((label) => word !== label && ` ${word} `.includes(` ${label} `)));
		const words = [...new Set([...shown, ...longer])].sort((a, b) => b.length - a.length).map(escaped);
		pattern = words.length ? new RegExp(`(?<![\\p{L}])(?:${words.join('|')})(?![\\p{L}])`, 'gu') : /(?!)/g;
		patterns.set(config.instruments, pattern);
	}
	return pattern;
}

/** Back to the file names' words, e.g. for a placeholder file: "Bratsche" → "Viola". "Bass Drum" is no "Bass" and stays. */
export function fileWords(text: string): string {
	const names = new Map([...labels()].map(([name, label]) => [label, name]));
	return text.replace(shownWords(), (word) => names.get(word) ?? word);
}
