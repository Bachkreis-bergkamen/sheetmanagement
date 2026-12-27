<script lang="ts">
	import type { ArtKey } from '#lib/music/piece-art.ts';
	import { logoLook, type LogoLook } from '#lib/music/logo-look.ts';
	import * as t from '#lib/i18n/texts.ts';
	import PieceArt from '../PieceArt.svelte';
	import type { PiecePicture } from './types.ts';

	/**
	 * The piece's cover, like a record sleeve: its composer's portrait or its film's logo, whole
	 * and in their own colours, else a small poster for its genre.
	 */
	let {
		art,
		picture,
		onfail
	}: {
		art: ArtKey;
		picture: PiecePicture | null;
		/** The picture didn't load (Wikimedia unreachable); the page shows the poster instead. */
		onfail: () => void;
	} = $props();

	const film = $derived(picture?.film ?? null);
	const portrait = $derived(film ? null : (picture?.portrait ?? null));

	/** How the logo is drawn, measured once it has loaded, so it lies on a ground it can be read on. */
	let look = $state<LogoLook | null>(null);
	/** Measures the logo when it has loaded, also when it was already there before the page woke up. */
	function measured(img: HTMLImageElement) {
		const run = () => (look = measureLogo(img));
		if (img.complete && img.naturalWidth) run();
		img.addEventListener('load', run);
		return { destroy: () => img.removeEventListener('load', run) };
	}
	function measureLogo(img: HTMLImageElement): LogoLook | null {
		try {
			const size = 48;
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = size;
			const context = canvas.getContext('2d', { willReadFrequently: true });
			if (!context) return null;
			context.drawImage(img, 0, 0, size, size);
			return logoLook(context.getImageData(0, 0, size, size).data, size);
		} catch {
			// A picture from elsewhere that may not be read: shown as it is.
			return 'light';
		}
	}
</script>

<div class="cover {film?.kind === 'logo' ? (look ?? 'measuring') : `poster ${film?.musical ? 'musical' : art}`}">
	{#if film}
		<img
			class={film.kind}
			src={film.src}
			alt={film.band ? t.piece.bandPicture(film.name) : film.musical ? t.piece.musicalPicture(film.name) : t.piece.filmPicture(film.name)}
			use:measured
			onerror={onfail}
		/>
	{:else if portrait}
		<img class="portrait" src={portrait.src} alt={t.piece.portrait(portrait.name)} onerror={onfail} />
	{:else}
		<div class="drawing"><PieceArt {art} /></div>
	{/if}
</div>

<style>
	.cover {
		/* The poster's two shades and the light behind its drawing; the ink is cream on all of them. */
		--from: #274b6d;
		--to: #12253a;
		--glow: #7fb2d9;
		position: relative;
		display: grid;
		place-items: center;
		width: 100%;
		aspect-ratio: 1;
		border-radius: var(--radius-m);
		background: var(--to);
		box-shadow:
			0 14px 34px rgb(0 0 0 / 0.38),
			0 0 0 1px rgb(255 255 255 / 0.14);
		overflow: hidden;
	}

	.cover img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	/* A face sits in the upper half of a portrait. */
	.portrait {
		object-fit: cover;
		object-position: 50% 18%;
	}

	.poster {
		background:
			radial-gradient(circle at 50% 46%, color-mix(in oklab, var(--glow) 55%, transparent) 0 36%, transparent 36.6%),
			linear-gradient(160deg, var(--from), var(--to));
		color: #fbf4e4;
	}

	.poster.weihnachten { --from: #1f5a43; --to: #0d2c22; --glow: #c79a3a; }
	.poster.filmmusik { --from: #3a3560; --to: #17142e; --glow: #8d7fd0; }
	.poster.musical { --from: #7a2f55; --to: #38122a; --glow: #e08aa0; }
	.poster.oper { --from: #8c1c2b; --to: #3f0a14; --glow: #d9894f; }
	.poster.jazz { --from: #24506b; --to: #101f33; --glow: #e0a13c; }
	.poster.pop-rock { --from: #8a3a1f; --to: #3d1420; --glow: #f0a050; }
	.poster.marsch-blasmusik { --from: #1f4470; --to: #11233f; --glow: #c9473f; }
	.poster.tanz-walzer { --from: #2c6a72; --to: #123238; --glow: #a9d3c4; }
	.poster.violin { --from: #7a4a24; --to: #35200f; --glow: #d79a52; }

	.drawing {
		width: 66%;
	}

	/* A logo keeps its colours and lies on the ground it was made for: dark letters on paper, light ones on black. */
	.cover.dark,
	.cover.on-light {
		background: #fbfaf6;
	}

	.cover.light,
	.cover.on-dark,
	.cover.measuring {
		background: #121110;
	}

	.logo,
	.icon {
		padding: 11%;
		object-fit: contain;
	}

	.icon {
		padding: 20%;
	}

	.measuring .logo {
		opacity: 0;
	}

	/* A photo of a musical's production fills the cover. */
	.photo .logo {
		padding: 0;
		object-fit: cover;
	}
</style>
