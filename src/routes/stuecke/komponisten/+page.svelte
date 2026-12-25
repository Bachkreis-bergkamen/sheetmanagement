<script lang="ts">
	import { onDestroy } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { enhance } from '$app/forms';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { KNOWN_COMPOSERS } from '#lib/music/known-composers.ts';
	import { bare } from '#lib/music/text.ts';
	import { composerAsUsual, searchWorks, suggestGenre, WikidataBusyError, workDetails } from '#lib/music/wikidata.ts';
	import type { Fill, FillField, SpellingGroup } from '#lib/repertoire/composer-tidy.ts';
	import { joinList } from '#lib/repertoire/lists.ts';

	/** One spelling per composer, and what's missing (#638): suggestions to accept, one by one or all at once. */
	let { data, form } = $props();
	const tx = t.composerTidy;
	const saving = new FormState();

	// ------------------------------------------------------------ spellings
	/** What was typed instead of the suggestion, by group; what was unticked, by spelling. */
	const typed = new SvelteMap<string, string>();
	const left = new SvelteSet<string>();
	const keyOf = (group: SpellingGroup) => group.spellings[0].name;
	const targetOf = (group: SpellingGroup) => (typed.get(keyOf(group)) ?? group.to).trim();
	/** The spellings that would change, and at how many pieces. */
	const changing = (group: SpellingGroup) => group.spellings.filter(({ name }) => !left.has(name) && name !== targetOf(group));
	const pieceCount = (group: SpellingGroup) => new Set(changing(group).flatMap(({ at }) => at)).size;
	const ready = $derived(data.groups.filter((group) => targetOf(group) && changing(group).length));

	// ------------------------------------------------------------ missing details
	let field = $state<FillField>('composer');
	const found = new SvelteMap<string, string>();
	const entered = new SvelteMap<string, string>();
	const cell = (fill: Fill) => `${fill.field} ${fill.id}`;
	const valueOf = (fill: Fill) => entered.get(cell(fill)) ?? (fill.value || found.get(cell(fill)) || '');
	const open = $derived(data.fills.filter((fill) => fill.field === field));
	const filled = $derived(open.filter((fill) => valueOf(fill).trim()));
	const sourceOf = (fill: Fill) => (entered.has(cell(fill)) ? undefined : fill.value ? fill.source : found.has(cell(fill)) ? 'wikidata' : undefined);

	// ------------------------------------------------------------ Wikidata, for what the archive can't tell
	const unknown = $derived([...new Map(data.fills.filter((fill) => !valueOf(fill).trim()).map((fill) => [fill.id, fill])).values()]);
	let looking = $state<{ done: number; all: number } | null>(null);
	let message = $state('');
	let stopped = false;
	onDestroy(() => (stopped = true));

	/** One title after the other: Wikidata is strict about how fast it is asked. */
	async function lookUp() {
		const list = unknown;
		const before = found.size;
		stopped = false;
		message = '';
		looking = { done: 0, all: list.length };
		try {
			for (const { id, title, composer } of list) {
				if (stopped) break;
				// Only a work of that very name: a near miss would put a stranger's name on the piece.
				const work = (await searchWorks(title, composer)).find(({ label }) => bare(label) === bare(title));
				if (work) {
					const { composers, kinds, year } = await workDetails(work.id);
					const genre = suggestGenre({ kinds, year }, data.genres);
					if (composers.length) found.set(`composer ${id}`, joinList(composers.map((name) => composerAsUsual(name, []))));
					if (genre) found.set(`genre ${id}`, genre);
				}
				looking.done++;
				await new Promise((resolve) => setTimeout(resolve, 400));
			}
			message = tx.lookedUp(found.size - before);
		} catch (error) {
			message = error instanceof WikidataBusyError ? tx.busy : tx.lookUpFailed;
		} finally {
			looking = null;
		}
	}

	const done = $derived.by(() => {
		if (!form) return '';
		if ('undone' in form) return tx.undone(Number(form.left));
		if ('renamed' in form) return tx.renamed(Number(form.renamed));
		if ('filled' in form) return tx.filled(Number(form.filled));
		return 'confirmed' in form ? tx.confirmed : '';
	});
</script>

{#snippet pairs(group: SpellingGroup)}
	{#each changing(group) as { name } (name)}
		<input type="hidden" name="von" value={name} />
		<input type="hidden" name="nach" value={targetOf(group)} />
	{/each}
{/snippet}
{#snippet cells(fill: Fill)}
	<input type="hidden" name="id" value={fill.id} />
	<input type="hidden" name="feld" value={fill.field} />
	<input type="hidden" name="wert" value={valueOf(fill)} />
{/snippet}

<Title title={tx.title} />
<Crumbs items={[{ href: '/stuecke/angaben', label: t.details.title }]} />
<PageHeader title={tx.title} lead={tx.lead} />

{#if form && 'message' in form && form.message}
	<p class="msg error" role="alert">{form.message}</p>
{:else if done}
	<p class="msg ok" role="status"><Icon name="check" size={16} />{done}</p>
{/if}

{#if data.steps.length}
	<details class="ui-card ui-disclosure steps" open={!!done}>
		<summary>{tx.steps}</summary>
		<p class="ui-hint">{tx.stepsLead(data.undoDays)}</p>
		<ul>
			{#each data.steps as step (step.id)}
				<li>
					<span>{tx.step[step.kind](step.names, step.count)} <span class="ui-hint">{formatDay(step.at.slice(0, 10), config.locale)}</span></span>
					<form method="POST" action="?/undo" use:enhance={saving.submit()}>
						<input type="hidden" name="schritt" value={step.id} />
						<button class="btn ghost small" disabled={saving.busy}><Icon name="history" size={14} />{tx.undo}</button>
					</form>
				</li>
			{/each}
		</ul>
	</details>
{/if}

<section aria-labelledby="schreibweisen">
	<div class="head">
		<h2 id="schreibweisen">{tx.spellings} {#if data.groups.length}<span class="count">{data.groups.length}</span>{/if}</h2>
		{#if ready.length > 1}
			<form method="POST" action="?/rename" use:enhance={saving.submit()}>
				{#each ready as group (keyOf(group))}{@render pairs(group)}{/each}
				<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{tx.renameAll(ready.length)}</button>
			</form>
		{/if}
	</div>
	{#if data.groups.length}
		<p class="ui-hint lead">{tx.spellingsLead}</p>
		<ul class="ui-list">
			{#each data.groups as group (keyOf(group))}
				{@const key = keyOf(group)}
				{@const count = pieceCount(group)}
				<li class="group">
					<ul class="names">
						{#each group.spellings as { name, at } (name)}
							<li>
								<label title={at.join(', ')}>
									<input type="checkbox" checked={!left.has(name)} onchange={() => (left.has(name) ? left.delete(name) : left.add(name))} />
									<span><strong>{name}</strong> <span class="ui-hint">{at.length === 1 ? at[0] : tx.pieces(at.length)}</span></span>
								</label>
							</li>
						{/each}
					</ul>
					<label class="field">
						{tx.becomes}
						<input value={typed.get(key) ?? group.to} oninput={(event) => typed.set(key, event.currentTarget.value)} list="full-names" maxlength="200" placeholder={tx.becomesHint} autocomplete="off" />
						{#if !targetOf(group)}<span class="ui-hint">{group.choices.length ? tx.several(group.choices.join(', ')) : tx.unknown}</span>{/if}
					</label>
					<div class="actions">
						<form method="POST" action="?/rename" use:enhance={saving.submit()}>
							{@render pairs(group)}
							<button class="btn secondary small" disabled={saving.busy || !targetOf(group) || !count}>{tx.rename(count)}</button>
						</form>
						<form method="POST" action="?/confirm" use:enhance={saving.submit()}>
							{#each group.spellings.filter(({ name }) => !left.has(name)) as { name } (name)}<input type="hidden" name="von" value={name} />{/each}
							<button class="btn ghost small" disabled={saving.busy} title={tx.keepHint(key)} aria-label="{tx.keep}: {tx.keepHint(key)}">{tx.keep}</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="msg info">{tx.noSpellings}</p>
	{/if}
</section>

<section aria-labelledby="fehlt">
	<div class="head">
		<h2 id="fehlt">{tx.missing}</h2>
		{#if filled.length > 1}
			<form method="POST" action="?/fill" use:enhance={saving.submit()}>
				{#each filled as fill (cell(fill))}{@render cells(fill)}{/each}
				<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{tx.takeAll(filled.length)}</button>
			</form>
		{/if}
	</div>
	<div class="head">
		<Segmented
			label={tx.missing}
			options={(['composer', 'genre'] as const).map((value) => ({ value, label: `${tx.fields[value]} (${data.fills.filter((fill) => fill.field === value).length})` }))}
			value={field}
			onchange={(value: FillField) => (field = value)}
		/>
		{#if looking}
			<span class="ui-hint" role="status">{tx.lookingUp(looking.done, looking.all)}</span>
			<button class="btn ghost small" type="button" onclick={() => (stopped = true)}>{tx.stop}</button>
		{:else if unknown.length}
			<button class="btn ghost small" type="button" title={tx.lookUpHint} onclick={lookUp}><Icon name="search" size={14} />{tx.lookUp(unknown.length)}</button>
		{/if}
	</div>
	{#if message}<p class="msg info" role="status">{message}</p>{/if}
	{#if open.length}
		<p class="ui-hint lead">{tx.missingLead}</p>
		<ul class="ui-list">
			{#each open as fill (cell(fill))}
				{@const source = sourceOf(fill)}
				<li class="fill">
					<span class="about">
						<a href="/stuecke/{encodeURIComponent(fill.id)}"><strong>{fill.title}</strong></a>
						{#if fill.composer}<span class="ui-hint">{fill.composer}</span>{/if}
					</span>
					<span class="value">
						<input
							value={valueOf(fill)}
							oninput={(event) => entered.set(cell(fill), event.currentTarget.value)}
							aria-label={tx.valueFor(tx.fields[fill.field], fill.title)}
							list={fill.field === 'genre' ? 'genres' : 'full-names'}
							maxlength="300"
							autocomplete="off"
						/>
						{#if source}<span class="ui-hint">{tx.sources[source]}</span>{/if}
					</span>
					<form method="POST" action="?/fill" use:enhance={saving.submit()}>
						{@render cells(fill)}
						<button class="btn secondary small" disabled={saving.busy || !valueOf(fill).trim()} aria-label={tx.takeFor(fill.title)}>{tx.take}</button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="msg info">{tx.noMissing}</p>
	{/if}
</section>

<datalist id="full-names">{#each KNOWN_COMPOSERS as { name } (name)}<option value={name}></option>{/each}</datalist>
<datalist id="genres">{#each data.genres as genre (genre)}<option value={genre}></option>{/each}</datalist>

<style>
	section {
		margin-top: var(--space-6);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		margin-bottom: var(--space-3);
	}

	h2 {
		margin: 0;
	}

	.count {
		color: var(--text-muted);
		font-weight: 400;
		font-variant-numeric: tabular-nums;
	}

	.lead {
		margin-bottom: var(--space-3);
	}

	.steps ul,
	.names {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.steps li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-2) 0;
	}

	.group,
	.fill {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3) var(--space-4);
		padding: var(--space-3) var(--space-4);
	}

	.names label {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		padding: var(--space-1) 0;
		cursor: pointer;
		overflow-wrap: anywhere;
	}

	.about,
	.value {
		display: grid;
		gap: 2px;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.about a {
		color: var(--text);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	@media (max-width: 720px) {
		.group,
		.fill {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-2);
		}
	}
</style>
