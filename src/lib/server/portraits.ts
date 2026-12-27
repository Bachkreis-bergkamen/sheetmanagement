import { splitList } from '#lib/repertoire/lists.ts';
import { LANGUAGE } from '#lib/i18n/index.ts';
import { searchText } from '#lib/music/text.ts';
import { cached } from './cache.ts';
import { appEnv, runInBackground } from './env.ts';

/**
 * A composer's or singer's portrait for a piece's banner, from Wikimedia Commons by way of
 * Wikidata. Whoever died before 1900 is shown in any case, as the picture is in the public domain;
 * later ones only with a free licence on Commons, which the page names with the author. The server
 * looks it up and passes the image on (/api/portraet), so members' devices never contact Wikimedia.
 */

const API = 'https://www.wikidata.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const SPARQL = 'https://query.wikidata.org/sparql';
/** Wikimedia asks servers to say who they are. */
const HEADERS = { 'user-agent': 'Notenarchiv/1.0 (https://github.com/Bachkreis-bergkamen/sheetmanagement)' };
/** Portraits and lifetimes don't change; misses are looked up again after the same time. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** A page doesn't wait longer than this for a first lookup; it shows the genre's picture meanwhile. */
const LOOKUP_TIMEOUT_MS = 2500;
const DIED_BEFORE = 1900;
/** Occupations on Wikidata, asked one after the other: composer, then singer, songwriter, singer-songwriter and musician. */
const OCCUPATIONS = [['Q36834'], ['Q177220', 'Q753110', 'Q488205', 'Q639669']];
/** Licences on Commons that let the app show a picture when it names the author. */
const FREE_LICENCE = /^(public domain|pd\b|cc0|no restrictions|cc[ -]by([ -]sa)?[ -]\d)/i;
/** Longer author lines are cut: they are for the credit under the picture. */
const MAX_AUTHOR = 60;

export interface Portrait {
	/** The person as Wikidata names them, for the picture's description. */
	name: string;
	/** The file on Wikimedia Commons, e.g. "Beethoven.jpg". */
	file: string;
	/** Who made the picture, and under which licence it may be shown. */
	author?: string;
	licence?: string;
	/** Died after 1900 or still alive: a photo rather than a painting. */
	modern?: boolean;
}

type Json = Record<string, any>;

async function call(params: Record<string, string>, api = API): Promise<Json> {
	const url = `${api}?${new URLSearchParams({ ...params, format: 'json' })}`;
	const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
	if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
	return response.json();
}

/**
 * A portrait from the few facts it needs: the image, the year of death and the names by language.
 * Later composers must be named exactly as asked for: "Strauss" finds Richard Strauss first, and
 * his face over a waltz by Johann Strauss would be a stranger's.
 */
export function portraitFrom(
	{ file, died, labels }: { file?: string; died?: number; labels: Record<string, string | undefined> },
	asked: string
): Portrait | null {
	if (!file) return null;
	const modern = died === undefined || died >= DIED_BEFORE;
	if (modern && !Object.values(labels).some((label) => label && searchText(label) === searchText(asked))) return null;
	const [first, second] = LANGUAGE === 'en' ? ['en', 'de'] : ['de', 'en'];
	return { name: labels[first] ?? labels.mul ?? labels[second] ?? '', file, ...(modern && { modern }) };
}

/** Author and licence from the file's page on Commons; the author may be written in HTML there. */
export function creditFrom(metadata: Record<string, { value?: string } | undefined> | undefined): { author?: string; licence?: string } {
	const plain = (html: string | undefined) =>
		(html ?? '')
			.replace(/<[^>]*>/g, ' ')
			.replace(/&(amp|quot|#0?39|nbsp|lt|gt);/g, (_, name) => ({ amp: '&', quot: '"', nbsp: ' ', lt: '<', gt: '>' })[name as string] ?? "'")
			.replace(/\s+/g, ' ')
			.trim();
	const author = plain(metadata?.Artist?.value);
	return {
		author: author.length > MAX_AUTHOR ? `${author.slice(0, MAX_AUTHOR - 1).trimEnd()}…` : author || undefined,
		licence: plain(metadata?.LicenseShortName?.value) || undefined
	};
}

/** Whether a later picture may be shown: a free licence, and an author to name where the licence asks for one. */
export function mayShow({ author, licence }: { author?: string; licence?: string }): boolean {
	return !!licence && FREE_LICENCE.test(licence) && (!!author || !/^cc[ -]by/i.test(licence));
}

/** The portrait with its credit; null for a later one that isn't free to show. */
async function credited(portrait: Portrait): Promise<Portrait | null> {
	const answer = call(
		{
			action: 'query',
			prop: 'imageinfo',
			iiprop: 'extmetadata',
			iiextmetadatafilter: 'Artist|LicenseShortName',
			titles: `File:${portrait.file}`,
			formatversion: '2'
		},
		COMMONS
	);
	// An old painting is free without its credit; for a photo no answer means no picture for now.
	const found = await (portrait.modern ? answer : answer.catch(() => null));
	const credit = creditFrom(found?.query?.pages?.[0]?.imageinfo?.[0]?.extmetadata);
	return portrait.modern && !mayShow(credit) ? null : { ...portrait, ...credit };
}

/** Rows from Wikidata's query service. */
export async function sparqlRows(query: string): Promise<Record<string, { value: string } | undefined>[]> {
	const response = await fetch(`${SPARQL}?${new URLSearchParams({ query })}`, {
		headers: { ...HEADERS, accept: 'application/sparql-results+json' },
		signal: AbortSignal.timeout(8000)
	});
	if (!response.ok) throw new Error(`Wikidata's query service answered ${response.status}`);
	return (await response.json())?.results?.bindings ?? [];
}

/** The portrait for a name, among composers first and then among those who sing or write songs. */
async function lookUp(name: string): Promise<Portrait | null> {
	for (const occupations of OCCUPATIONS) {
		const portrait = await lookUpAmong(name, occupations);
		if (portrait) return credited(portrait);
	}
	return null;
}

/**
 * Only the best match counts: taking the next one could show a stranger's face. Asks only for
 * the image, the year of death and the names: a famous composer's whole entity is too much for a
 * Worker to read (#318).
 */
async function lookUpAmong(name: string, occupations: string[]): Promise<Portrait | null> {
	const among = occupations.map((id) => `P106=${id}`).join('|');
	const search = await call({ action: 'query', list: 'search', srsearch: `${name} haswbstatement:${among}`, srlimit: '1', srprop: '' });
	const id = search.query?.search?.[0]?.title;
	if (typeof id !== 'string' || !/^Q\d+$/.test(id)) return null;
	const [row] = await sparqlRows(`SELECT (SAMPLE(?image_) AS ?image) (MIN(?year) AS ?died) (GROUP_CONCAT(DISTINCT ?label; separator="|") AS ?labels) WHERE {
 OPTIONAL { wd:${id} wdt:P18 ?image_ }
 OPTIONAL { wd:${id} p:P570/psv:P570 [ wikibase:timeValue ?date; wikibase:timePrecision ?precision ] FILTER(?precision >= 9) BIND(YEAR(?date) AS ?year) }
 OPTIONAL { wd:${id} rdfs:label ?l FILTER(LANG(?l) IN ("de", "en", "mul")) BIND(CONCAT(LANG(?l), ":", STR(?l)) AS ?label) }
}`);
	return portraitFrom(portraitFacts(row), name);
}

/** The facts in a row of the query above. */
export function portraitFacts(row: Record<string, { value: string } | undefined> | undefined) {
	const labels: Record<string, string> = {};
	for (const each of (row?.labels?.value ?? '').split('|')) {
		const at = each.indexOf(':');
		if (at > 0) labels[each.slice(0, at)] ??= each.slice(at + 1);
	}
	const url = row?.image?.value;
	const died = row?.died?.value ? Number(row.died.value) : undefined;
	return {
		file: url ? decodeURIComponent(url.slice(url.lastIndexOf('/') + 1)) : undefined,
		died: Number.isFinite(died) ? died : undefined,
		labels
	};
}

/** The portrait for one name, cached; null when there's none or Wikidata doesn't answer in time. */
export async function composerPortrait(name: string): Promise<Portrait | null> {
	const key = searchText(name).replace(/\s+/g, ' ').trim();
	if (!key) return null;
	try {
		const { value } = await cached<Portrait | null>({
			key: `portrait:v2:${key}`,
			maxAgeMs: MAX_AGE_MS,
			build: () => lookUp(name),
			kv: appEnv().CACHE,
			waitUntil: runInBackground,
			timeoutMs: LOOKUP_TIMEOUT_MS
		});
		return value;
	} catch (cause) {
		console.error('Looking up a portrait failed:', cause instanceof Error ? cause.message : cause);
		return null;
	}
}

/** The first composer of a list who has a portrait, with the name it was found by; looked up side by side. */
export async function portraitFor(composers: string | undefined): Promise<(Portrait & { query: string }) | null> {
	const names = splitList(composers).slice(0, 3);
	const found = await Promise.all(names.map(composerPortrait));
	const i = found.findIndex(Boolean);
	return i === -1 ? null : { ...found[i]!, query: names[i] };
}

/** The picture itself, as a 400 px wide thumbnail. */
export function portraitImageUrl(file: string): string {
	return `https://commons.wikimedia.org/w/index.php?${new URLSearchParams({ title: `Special:FilePath/${file}`, width: '400' })}`;
}

/** The file's page on Commons, for the credit under the picture. */
export function portraitPageUrl(file: string): string {
	return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`;
}

export const portraitHeaders = HEADERS;
