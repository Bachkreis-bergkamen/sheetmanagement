<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Section from './Section.svelte';
	import type { EventData } from './types.ts';

	/** For planners: who came to a concert's rehearsals, in all and per piece. */
	let { summary }: { summary: Extract<NonNullable<EventData['attendance']>, { kind: 'concert' }> } = $props();
</script>

{#if summary.table}
	<Section title={t.attendance.overview}>
		<div class="ui-card attendance">
			<p class="hint">{t.attendance.overviewLead(summary.taken)} {t.attendance.overviewHint}</p>
			<div class="scroll">
				<table>
					<thead>
						<tr>
							<th>{t.attendance.person}</th>
							<th>{t.attendance.total}</th>
							{#each summary.table.columns as column, i (i)}<th title={column}><span>{column}</span></th>{/each}
						</tr>
					</thead>
					<tbody>
						{#each summary.table.rows as row, r (r)}
							<tr>
								<td>{row.name}</td>
								<td class="count" class:low={row.of && row.present / row.of < 0.5}>{t.attendance.count(row.present, row.of)}</td>
								{#each row.pieces as cell, i (i)}
									<td class="count" class:low={cell && cell.of && cell.present === 0}>{cell ? t.attendance.count(cell.present, cell.of) : '–'}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	</Section>
{/if}

<style>
	.attendance {
		padding: var(--space-4);
	}

	.hint {
		margin: 0 0 var(--space-3);
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.scroll {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	th,
	td {
		padding: var(--space-2);
		border-bottom: 1px solid var(--hairline);
		text-align: left;
		white-space: nowrap;
	}

	th {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
	}

	th span {
		display: inline-block;
		max-width: 9rem;
		overflow: hidden;
		text-overflow: ellipsis;
		vertical-align: bottom;
	}

	td.count {
		font-variant-numeric: tabular-nums;
	}

	td.low {
		color: var(--danger);
		font-weight: 600;
	}
</style>
