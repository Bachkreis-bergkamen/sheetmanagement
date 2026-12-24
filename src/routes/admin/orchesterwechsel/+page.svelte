<script lang="ts">
	import { enhance } from '$app/forms';
	import { orchestrasAfter } from '#lib/access/orchestra-switch.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';

	/** Many members change orchestra at once (#618): choose, look at the preview, save. */
	let { data, form } = $props();
	const tx = t.orchestraSwitch;
	const INACTIVE = 'inaktiv';

	let from = $state('');
	let target = $state('');
	let chosen = $state<string[]>([]);
	let preview = $state(false);
	const saving = new FormState();

	/** The last orchestra in the configuration that has members is the youngest one: most changes start there. */
	const sources = $derived(data.orchestras.filter((orchestra) => data.members.some((member) => member.orchestras.includes(orchestra))));
	const source = $derived(sources.includes(from) ? from : (sources.at(-1) ?? ''));
	const targets = $derived([...data.orchestras.filter((orchestra) => orchestra !== source).map((orchestra) => ({ value: orchestra, label: orchestra })), { value: INACTIVE, label: tx.inactive }]);
	const goal = $derived(targets.some((each) => each.value === target) ? target : '');
	const candidates = $derived(data.members.filter((member) => member.orchestras.includes(source)));
	const moving = $derived(candidates.filter((member) => chosen.includes(member.email)));
	const place = (to: string | null) => (to === null || to === INACTIVE ? tx.inactive : to);

	function pickSource(orchestra: string) {
		from = orchestra;
		chosen = [];
	}

	function show(on: boolean) {
		preview = on;
		window.scrollTo({ top: 0 });
	}

	const submit = saving.submit({
		onSuccess: () => {
			chosen = [];
			show(false);
		}
	});
</script>

<Title title={tx.title} />
<Crumbs items={[{ href: '/admin', label: t.admin.title }]} />
<PageHeader title={preview ? tx.previewTitle : tx.title} lead={preview ? tx.previewLead : tx.lead} />

{#if form && 'message' in form && form.message}
	<p class="msg error" role="alert">{form.message}</p>
{:else if form && 'undone' in form && form.undone}
	<p class="msg ok" role="status"><Icon name="check" size={16} />{tx.undone(Number(form.left))}</p>
{/if}

{#if !data.ready}
	<p class="msg info">{t.admin.notSetUp}</p>
{:else if preview}
	<p class="summary"><strong>{t.admin.memberCount(moving.length)}</strong> <span>{source}</span><Icon name="arrow" size={16} /><span>{place(goal)}</span></p>
	<ul class="ui-list">
		{#each moving as member (member.email)}
			<li class="person">
				<Avatar name={member.name} instrument={member.instrument} />
				<span class="about">
					<strong>{member.name}</strong>
					<span class="ui-hint">
						{#if goal === INACTIVE}
							{tx.becomesInactive(member.orchestras.join(', '))}
						{:else}
							{tx.becomes(member.orchestras.join(', '), orchestrasAfter(member.orchestras, source, goal, data.orchestras).join(', '))}
						{/if}
					</span>
					{#if member.roles[source]}<span class="role"><Icon name="alert" size={14} />{tx.role(member.roles[source])}</span>{/if}
				</span>
			</li>
		{/each}
	</ul>
	<form class="bar" method="POST" action="?/switch" use:enhance={submit}>
		<input type="hidden" name="von" value={source} />
		<input type="hidden" name="nach" value={goal} />
		{#each moving as member (member.email)}<input type="hidden" name="mitglied" value={member.email} />{/each}
		<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{tx.save(moving.length)}</button>
		<button class="btn ghost" type="button" onclick={() => show(false)}>{tx.back}</button>
	</form>
{:else}
	{#if data.last}
		<form class="ui-card last" method="POST" action="?/undo" use:enhance={saving.submit()}>
			<p>{tx.last(data.last.count, data.last.from, place(data.last.to), formatDay(data.last.at.slice(0, 10), config.locale))}</p>
			<button class="btn secondary" disabled={saving.busy}><Icon name="history" size={16} />{tx.undo}</button>
		</form>
	{/if}
	{#if !source}
		<p class="msg info">{tx.empty}</p>
	{:else}
		<div class="choose">
			<div>
				<h2 class="ui-label" id="von">{tx.from}</h2>
				<Segmented label={tx.from} options={sources.map((orchestra) => ({ value: orchestra, label: orchestra }))} value={source} onchange={pickSource} />
			</div>
			<div>
				<h2 class="ui-label" id="nach">{tx.to}</h2>
				<Segmented label={tx.to} options={targets} value={goal} onchange={(value: string) => (target = value)} />
			</div>
		</div>
		<div class="who">
			<h2 class="ui-label">{tx.who}<span class="count">{moving.length}/{candidates.length}</span></h2>
			<button class="btn ghost small" type="button" onclick={() => (chosen = moving.length === candidates.length ? [] : candidates.map((member) => member.email))}>{moving.length === candidates.length ? tx.none : tx.all}</button>
		</div>
		<ul class="ui-list columns">
			{#each candidates as member (member.email)}
				<li>
					<label class="person">
						<input type="checkbox" value={member.email} bind:group={chosen} />
						<span class="about">
							<strong>{member.name}</strong>
							<span class="ui-hint">{[member.instrument, member.orchestras.length > 1 && member.orchestras.join(', '), member.status !== 'aktiv' && t.profile.statuses[member.status]].filter(Boolean).join(' · ')}</span>
						</span>
					</label>
				</li>
			{/each}
		</ul>
		<div class="bar">
			<button class="btn" type="button" disabled={!goal || !moving.length} onclick={() => show(true)}><Icon name="eye" size={16} />{tx.preview}</button>
			{#if !goal || !moving.length}<span class="ui-hint">{!goal ? tx.choose : tx.nobody}</span>{/if}
		</div>
	{/if}
{/if}

<style>
	.last {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	.last p {
		margin: 0;
	}

	.choose {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4) var(--space-6);
		margin-bottom: var(--space-5);
	}

	.who {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-2);
	}

	.count {
		margin-left: var(--space-2);
		font-variant-numeric: tabular-nums;
	}

	.person {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		padding: var(--space-2) var(--space-4);
	}

	label.person {
		cursor: pointer;
	}

	.about {
		display: grid;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.role {
		display: flex;
		align-items: baseline;
		gap: var(--space-1);
		color: var(--warn);
		font-size: var(--text-sm);
	}

	.role :global(svg) {
		flex: none;
		translate: 0 2px;
	}

	.summary {
		margin-bottom: var(--space-3);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	/* The next step stays in reach under a long list. */
	.bar {
		position: sticky;
		bottom: var(--space-4);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		width: fit-content;
		max-width: 100%;
		margin-top: var(--space-4);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow-raised);
	}

	@media (max-width: 720px) {
		.bar {
			bottom: calc(var(--space-3) + var(--tabbar-height) + env(safe-area-inset-bottom));
		}
	}
</style>
