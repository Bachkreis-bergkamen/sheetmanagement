<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import type { Program } from './types.ts';

	/** After saving in the programme editor: that it worked, and how Drive went. */
	let { program }: { program: Program } = $props();
</script>

{#if program.saved}<p class="ui-saved" role="status"><Icon name="check" size={16} />{t.editor.saved}</p>{/if}
{#if program.driveAuto === 'ok'}<p class="ui-saved" role="status"><Icon name="folder" size={16} />{t.currentProgram.autoDone}</p>{/if}
{#if program.driveAuto === 'fehler'}<p class="ui-saved warn" role="status"><Icon name="alert" size={16} />{t.currentProgram.autoFailed}</p>{/if}
