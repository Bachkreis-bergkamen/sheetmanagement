import * as t from '#lib/i18n/texts.ts';

/**
 * What everyone taking part in a date needs on the day (#570): when to be there and where to meet,
 * what to wear, what to bring. Written by whoever plans it, shown to members and parents; the
 * public concert feed never gets it.
 */
export interface DateInfo {
	/** "16:15": be there by. */
	arrive?: string;
	/** "Bühneneingang, Hofseite" */
	meet?: string;
	wear?: string;
	bring?: string;
	note?: string;
}

export const DATE_INFO_LIMITS = { meet: 200, wear: 200, bring: 300, note: 1000 } as const;

/** The form's fields; empty ones are left out, so a form sent empty takes the card away. A time that isn't one is reported. */
export function dateInfoFromForm(data: FormData): { info: DateInfo } | { problem: 'bad-time' } {
	const text = (name: string) => String(data.get(name) ?? '').trim();
	const info: DateInfo = {};
	// Some browsers send seconds along: "16:15:00".
	const arrive = text('arrive');
	const time = /^([01]\d|2[0-3]):[0-5]\d(?=:\d\d$|$)/.exec(arrive)?.[0];
	if (arrive && !time) return { problem: 'bad-time' };
	if (time) info.arrive = time;
	for (const key of ['meet', 'wear', 'bring', 'note'] as const) {
		const value = text(key).slice(0, DATE_INFO_LIMITS[key]);
		if (value) info[key] = value;
	}
	return { info };
}

/** The info as labelled lines, for the card, the calendar feed and sharing; time and place go together. */
export function dateInfoLines(info: DateInfo): { key: 'arrive' | 'wear' | 'bring' | 'note'; label: string; text: string }[] {
	const there = [info.arrive && t.dateInfo.by(info.arrive), info.meet].filter(Boolean).join(' · ');
	return [
		{ key: 'arrive' as const, label: t.dateInfo.arrive, text: there },
		{ key: 'wear' as const, label: t.dateInfo.wear, text: info.wear ?? '' },
		{ key: 'bring' as const, label: t.dateInfo.bring, text: info.bring ?? '' },
		{ key: 'note' as const, label: t.dateInfo.note, text: info.note ?? '' }
	].filter((line) => line.text);
}
