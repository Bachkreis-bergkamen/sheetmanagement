import type { IconName } from '#lib/components/Icon.svelte';
import type { CheckItem } from '#lib/repertoire/concert-check.ts';
import * as t from '#lib/i18n/texts.ts';
import type { ToolLink } from './date-page.ts';

/**
 * What the "Planung" of a concert (`/kalender/[id]?planung`) shows: one row per area, each with where it
 * stands, what the Konzert-Check still finds open there, and what a planner works with. One place per
 * area, rather than a check, a list of tools and the forms below one another. Free of markup, so it can be tested.
 */

/** Also the row's anchor and the value of `?planung=`. */
export const AREAS = ['programm', 'proben', 'noten', 'mitwirkende', 'website', 'drucken'] as const;
export type AreaKey = (typeof AREAS)[number];

export interface PlanningArea {
	key: AreaKey;
	icon: IconName;
	title: string;
	/** Where it stands, in a few words. */
	facts: string;
	/** What the check still finds open here. */
	open: CheckItem[];
	/** The area's main job, one tap away without unfolding it. */
	action?: ToolLink;
	/** What else there is to do, once unfolded. */
	links: ToolLink[];
	/** There's something to unfold: links, or a form or table of the page's own. */
	folds: boolean;
}

/** Which area each point of the check (`concert-check.ts`) belongs to. */
const AREA_OF: Record<string, AreaKey> = { program: 'programm', duration: 'programm', plan: 'proben', parts: 'noten', loans: 'noten', report: 'drucken' };

export interface PlanningInput {
	/** The concert's id, ready for a link. */
	id: string;
	/** Null once the concert is long over, or for those who don't plan programmes. */
	check: CheckItem[] | null;
	pieces: number;
	rehearsals: number;
	/** Who plays it, and who organises it when it isn't us. */
	performers: string[];
	organizer?: string;
	/** On the website; null for those who can't change it. */
	published: boolean | null;
	/** Areas with a form or a table of their own on the page. */
	panels: AreaKey[];
	/** The planners' links; null where the page shows them beside the programme and the rehearsals instead. */
	tools: {
		canEdit: boolean;
		canPrintSet: boolean;
		suggestions: number;
		jointUrl?: string;
		jointNames: string[];
		rehearsalPlanUrl?: string;
		addRehearsalUrl?: string;
		attendance?: { href: string; label: string };
		printUrl?: string;
		reportUrl?: string;
		tickets: ToolLink[];
	} | null;
}

/** The areas with anything to see or do in them, in the order a concert is planned. */
export function planningAreas({ id, check, pieces, rehearsals, performers, organizer, published, panels, tools }: PlanningInput): PlanningArea[] {
	const words = t.concert.areas;
	const points = (key: AreaKey, ok: boolean) => (check ?? []).filter((item) => (AREA_OF[item.key] ?? 'programm') === key && item.ok === ok);
	/** The check's own words for what's done. */
	const done = (key: AreaKey, ...skip: string[]) => points(key, true).filter((item) => !skip.includes(item.key)).map((item) => item.text);
	const link = (href: string | false | undefined, icon: IconName, text: string, note?: string): ToolLink[] => (href ? [{ href, icon, text, note }] : []);
	const programUrl = `/kalender/${id}/programm`;

	const all: (Omit<PlanningArea, 'facts' | 'open' | 'folds'> & { facts: (string | undefined | false)[] })[] = [
		{
			key: 'programm',
			icon: 'music',
			title: t.concert.program,
			facts: [pieces > 0 && t.editor.shareCount(pieces), ...done('programm', 'program')],
			action: tools?.canEdit ? { href: programUrl, icon: 'edit', text: t.editor.edit } : undefined,
			links: tools?.canEdit
				? [
						...link(tools.suggestions > 0 && `${programUrl}#vorschlaege`, 'bulb', t.editor.openSuggestions(tools.suggestions)),
						...link(tools.jointUrl, 'link', t.editor.addJoint(tools.jointNames))
					]
				: []
		},
		{
			key: 'proben',
			icon: 'calendar',
			title: t.concert.rehearsals,
			facts: [rehearsals ? t.rehearsalPlan.times(rehearsals) : t.concert.noRehearsals, ...done('proben')],
			action: tools?.rehearsalPlanUrl ? { href: tools.rehearsalPlanUrl, icon: 'edit', text: t.rehearsalPlan.edit } : undefined,
			links: [
				...link(tools?.addRehearsalUrl, 'plus', t.concert.addRehearsal),
				...link(tools?.attendance?.href, 'users', t.concert.lastAttendance, tools?.attendance?.label)
			]
		},
		{
			key: 'noten',
			icon: 'parts',
			title: words.parts,
			facts: done('noten'),
			links: link(!!tools?.canPrintSet && pieces > 0 && `/kalender/${id}/stimmensatz`, 'file', t.partSet.link)
		},
		{
			key: 'mitwirkende',
			icon: 'users',
			title: t.partners.over,
			facts: [performers.join(', '), organizer && t.partners.organizedBy(organizer)],
			links: []
		},
		{
			key: 'website',
			icon: 'globe',
			title: tools?.tickets.length ? words.websiteAndTickets : t.concert.publish.title,
			facts: [published !== null && (published ? t.concert.publish.on : t.concert.publish.off)],
			links: tools?.tickets ?? []
		},
		{
			key: 'drucken',
			icon: 'print',
			title: t.print.link,
			facts: [tools?.printUrl && t.print.handout, tools?.printUrl && t.print.setlist, tools?.reportUrl && t.musicReport.tab],
			links: [...link(tools?.printUrl, 'print', `${t.print.handout} · ${t.print.setlist}`), ...link(tools?.reportUrl, 'table', t.musicReport.tab)]
		}
	];
	return all
		.map((area) => ({
			...area,
			facts: area.facts.filter(Boolean).join(' · '),
			open: points(area.key, false),
			folds: area.links.length > 0 || panels.includes(area.key)
		}))
		.filter((area) => area.folds || area.action || area.open.length);
}
