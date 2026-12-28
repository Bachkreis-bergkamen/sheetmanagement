#!/usr/bin/env node
/**
 * Writes which of the app's files a device keeps ahead of time (#635), after `vite build`:
 * `pages`, what members use in the hall, when the app is first opened; `viewer`, which draws
 * their parts, once a member's own pages are kept. Every other file is kept once it was used
 * (src/service-worker/index.ts), so an organiser's pages cost a member nothing. The list lies
 * next to the app's files; `pnpm budget` checks the size of both.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

/** Open offline without having been opened before. */
const PAGES = ['/', '/kalender', '/kalender/[id]', '/stuecke', '/stuecke/[id]', '/meine-noten', '/ueben/[id]'];
/** Loaded when a part opens, so no page lists them: the viewer in the hall, and pdf.js with its worker and decoders. */
const VIEWER = [/\/ConcertMode\.svelte$/, /\/OwnScoreViewer\.svelte$/, /^score-reader$/, /\/pdfjs-dist\/.*\/pdf(\.worker\.min)?\.mjs$/];
/** pdf.js's decoders for scans, built with the service worker, so they aren't in the client's manifest. */
const DECODERS = /^(jbig2|openjpeg|qcms_bg)\.[\w-]+\.wasm$/;
/** From static/: what every page shows. */
const STATIC = ['/favicon.png', '/logo.svg', '/fonts/barlow-condensed-latin-600-normal.woff2', '/fonts/barlow-condensed-latin-700-normal.woff2'];

const OUT = '.svelte-kit/output';
const ASSETS = '.cloudflare/output/v1/workers/default/assets';
export const LIST = '_app/offline-files.json';

const read = (file) => readFileSync(`${OUT}/${file}`, 'utf8');
const strings = (source) => [...source.matchAll(/"([^"]+)"/g)].map((match) => match[1]);

export function offlineFiles() {
	const manifest = read('server/manifest.js');
	const pages = new Set(strings(manifest.match(/client: \{[^}]*\}/)[0]).filter((file) => file.startsWith('_app/')));
	for (const id of PAGES) {
		const found = manifest.match(new RegExp(`id: "${id.replace(/[\\[\](){}.*+?^$|]/g, '\\$&')}",[\\s\\S]*?page: \\{ layouts: \\[([^\\]]*)\\], errors: \\[([^\\]]*)\\], leaf: (\\d+) \\}`));
		if (!found) throw new Error(`No page ${id} in the build: update PAGES in scripts/offline-files.mjs.`);
		const nodes = `${found[1]},${found[2]},${found[3]}`.split(',').map((node) => node.trim()).filter(Boolean);
		for (const node of nodes) for (const name of ['imports', 'stylesheets', 'fonts']) for (const file of strings(read(`server/nodes/${node}.js`).match(new RegExp(`export const ${name} = \\[([^\\]]*)\\]`))[1])) pages.add(file);
	}
	const viewer = new Set();
	const chunks = JSON.parse(read('client/.vite/manifest.json'));
	const add = (key) => {
		const chunk = chunks[key];
		if (!chunk || viewer.has(chunk.file)) return;
		viewer.add(chunk.file);
		for (const file of [...(chunk.css ?? []), ...(chunk.assets ?? [])]) viewer.add(file);
		for (const next of chunk.imports ?? []) add(next);
	};
	for (const wanted of VIEWER) {
		const keys = Object.keys(chunks).filter((key) => wanted.test(chunks[key].src ?? '') || wanted.test(chunks[key].name ?? ''));
		if (!keys.length) throw new Error(`Nothing in the build matches ${wanted}: update VIEWER in scripts/offline-files.mjs.`);
		keys.forEach(add);
	}
	const decoders = readdirSync(`${OUT}/client/_app/immutable/assets`).filter((name) => DECODERS.test(name));
	if (decoders.length !== 3) throw new Error(`Expected pdf.js's three decoders in the build, found ${decoders.join(', ') || 'none'}.`);
	for (const name of decoders) viewer.add(`_app/immutable/assets/${name}`);
	const paths = (files) => files.map((file) => `/${file}`).sort();
	return { pages: [...paths([...pages]), ...STATIC], viewer: paths([...viewer].filter((file) => !pages.has(file))) };
}

if (process.argv[1]?.endsWith('offline-files.mjs')) {
	const files = offlineFiles();
	const lost = [...files.pages, ...files.viewer].filter((file) => !existsSync(`${ASSETS}${file}`));
	if (lost.length) throw new Error(`Not among the built files: ${lost.join(', ')}`);
	writeFileSync(`${ASSETS}/${LIST}`, JSON.stringify(files));
	console.log(`Wrote ${ASSETS}/${LIST}: ${files.pages.length} files for the pages, ${files.viewer.length} for the viewer.`);
}
