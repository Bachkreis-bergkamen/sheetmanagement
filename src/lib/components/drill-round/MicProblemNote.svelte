<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { MicProblem } from '#lib/practice/drills/sound.ts';

	/** Why the microphone couldn't be turned on. */
	let { problem }: { problem: MicProblem } = $props();
</script>

<p class="msg error">{problem === 'insecure' ? t.practice.tuner.insecure : t.practice.tuner.noMic}</p>
