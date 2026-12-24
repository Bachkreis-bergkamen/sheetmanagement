<script lang="ts">
	import { untrack, type ComponentProps } from 'svelte';
	import type { ProfileId } from '#lib/practice/drills/instruments.ts';
	import type { CardState, DrillCard } from '#lib/practice/drills/progression.ts';
	import { dayKey, REFLECTION_MAX, type DrillData, type Reflection } from '#lib/practice/drills/progress.ts';
	import type { Side } from '#lib/practice/drills/reach.ts';
	import type { Clef } from '#lib/practice/drills/theory.ts';
	import { DAILY_REVIEW, dailyPlan, nextDailyStep, type DailyStep, type Kind } from '#lib/practice/hub/hub.ts';
	import * as t from '#lib/i18n/texts.ts';
	import DailyRound from '../DailyRound.svelte';
	import DrillRound from '../DrillRound.svelte';
	import SightRound from '../SightRound.svelte';

	/**
	 * The round being played: one drill, a melody at sight, or the daily round (#315) with its
	 * steps as planned when it started. The page keeps the progress; this only reports to it.
	 */
	let {
		kind,
		drills,
		instrument,
		clefs,
		sound,
		orders,
		cards,
		warmupScale,
		tryNote,
		program,
		ontry,
		onanswer,
		onpractised,
		onsetting,
		onreflection,
		ondaily,
		onexit
	}: {
		kind: Kind;
		drills: DrillData;
		instrument: ProfileId;
		clefs: Clef[];
		sound: boolean;
		/** Each drill's items in the order they're learned. */
		orders: Record<Kind, string[]>;
		cards: Record<DrillCard, CardState>;
		/** The scale the daily round warms up with. */
		warmupScale: string | null;
		/** This round's try at a note beyond the range. */
		tryNote: { id: string; name: string; side: Side } | null;
		program: ComponentProps<typeof DailyRound>['program'];
		ontry: (reached: boolean) => void;
		onanswer: ComponentProps<typeof DrillRound>['onanswer'];
		/** A melody read counts for the day's practice. */
		onpractised: (correct: boolean, ms: number, skill: string) => void;
		onsetting: (change: Partial<DrillData['settings']>) => void;
		onreflection: (reflection: Reflection) => void;
		/** A step of the daily round is over; `done` after the last. */
		ondaily: (done: boolean) => void;
		onexit: () => void;
	} = $props();

	const tx = t.drills;
	const steps = untrack(() => dailyPlan(cards, warmupScale));
	let daily = $state<DailyStep>(steps[0]);
	const before = untrack(() => drills.days[dayKey()]?.ms ?? 0);
	const minutes = $derived(Math.max(0, Math.round(((drills.days[dayKey()]?.ms ?? 0) - before) / 60_000)));
	function next() {
		daily = nextDailyStep(steps, daily);
		ondaily(daily === 'done');
	}
</script>

{#if kind === 'sight' || kind === 'entry'}
	{@const entry = kind === 'entry'}
	<SightRound
		mode={entry ? 'entry' : 'sight'}
		duet={!!drills.settings.duet}
		{instrument}
		{clefs}
		level={entry ? drills.settings.entry?.[instrument] : drills.settings.sight?.[instrument]}
		readAhead={!!drills.settings.readAhead}
		title={tx.kinds[kind].title}
		onlevel={(state) => onsetting(entry ? { entry: { ...drills.settings.entry, [instrument]: state } } : { sight: { ...drills.settings.sight, [instrument]: state } })}
		onreadahead={(readAhead) => onsetting({ readAhead })}
		onduet={(duet) => onsetting({ duet })}
		auto={drills.settings.autoAdvance !== false}
		onauto={(autoAdvance) => onsetting({ autoAdvance })}
		onpractice={(ms, good) => onpractised(good, ms, entry ? 'entry' : 'sight')}
		{onexit}
	/>
{:else if kind === 'mix'}
	<DailyRound
		{steps}
		step={daily}
		last={drills.reflection ?? null}
		{minutes}
		onsave={(text) => onreflection({ day: dayKey(), text: text.trim().slice(0, REFLECTION_MAX) })}
		{onexit}
		onskip={next}
		{program}
	>
		{#key daily}
			{#if daily === 'sight'}
				<SightRound
					{instrument}
					{clefs}
					level={drills.settings.sight?.[instrument]}
					readAhead={!!drills.settings.readAhead}
					title={tx.daily.steps.sight}
					length={1}
					onlevel={(state) => onsetting({ sight: { ...drills.settings.sight, [instrument]: state } })}
					onreadahead={(readAhead) => onsetting({ readAhead })}
					onpractice={(ms, good) => onpractised(good, ms, 'sight')}
					auto={drills.settings.autoAdvance !== false}
					onauto={(autoAdvance) => onsetting({ autoAdvance })}
					onfinish={next}
					{onexit}
				/>
			{:else}
				<DrillRound
					order={daily === 'warmup' && warmupScale ? [warmupScale] : orders.mix}
					length={daily === 'warmup' ? 1 : DAILY_REVIEW}
					{clefs}
					{instrument}
					states={drills.items}
					{sound}
					title={tx.daily.steps[daily]}
					tapOffset={drills.settings.tapOffset}
					settings={daily === 'warmup' ? { ...drills.settings, drone: drills.settings.drone && drills.settings.drone !== 'off' ? drills.settings.drone : 'tonic' } : drills.settings}
					{onanswer}
					oncalibrate={(tapOffset) => onsetting({ tapOffset })}
					{onsetting}
					onfinish={next}
					{onexit}
				/>
			{/if}
		{/key}
	</DailyRound>
{:else}
	<DrillRound
		order={orders[kind]}
		{clefs}
		{instrument}
		states={drills.items}
		{sound}
		title={tx.kinds[kind].title}
		tapOffset={drills.settings.tapOffset}
		settings={drills.settings}
		{tryNote}
		{ontry}
		{onanswer}
		oncalibrate={(tapOffset) => onsetting({ tapOffset })}
		{onsetting}
		{onexit}
	/>
{/if}
