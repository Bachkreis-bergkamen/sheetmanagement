import { FEATURE_TABS, type Features } from '#lib/features.ts';
import { defaultRows, type SharedParts } from '#lib/music/instrument-groups.ts';
import { LAYOUT, type TabKey } from '#lib/repertoire/sheet.ts';
import { getStore } from './db/index.ts';
import { ensureTab, replaceRows } from './sheet-writes.ts';

const ALL_TABS = Object.keys(LAYOUT) as TabKey[];

export interface DataTab {
	key: TabKey;
	name: string;
	present: boolean;
	/** Missing, and not needed: its feature is off (#134). */
	off: boolean;
}

/** Which of the orchestra's tabs D1 has. A tab of a feature that's off isn't needed, unless it's there anyway. */
export async function dataTabs(features: Features): Promise<DataTab[]> {
	const present = new Set(Object.keys(await getStore().readData()));
	return ALL_TABS.map((key) => {
		const feature = FEATURE_TABS[key];
		const has = present.has(key);
		return { key, name: LAYOUT[key].tab, present: has, off: !has && !!feature && !features[feature] };
	});
}

/**
 * Adds the tabs D1 doesn't have yet, except those of features that are off: how a new
 * installation starts, and how a feature switched on later gets its tab. A new
 * "Instrumentgruppen" starts with the preset's groups, so there's something to edit. Safe to run
 * again at any time: it never removes or changes rows.
 */
export async function setUpData({ features, sharedParts }: { features: Features; sharedParts?: SharedParts }): Promise<{ createdTabs: string[] }> {
	const missing = (await dataTabs(features)).filter((tab) => !tab.present && !tab.off).map((tab) => tab.key);
	for (const key of missing) await ensureTab(key);
	const groups = defaultRows(sharedParts);
	if (missing.includes('instrumentGroups') && groups.length) await replaceRows('instrumentGroups', groups);
	return { createdTabs: missing.map((key) => LAYOUT[key].tab) };
}
