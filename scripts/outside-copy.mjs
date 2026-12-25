#!/usr/bin/env node
/**
 * The copy of data, scans and photos outside Google and Cloudflare (#639), from the outside:
 * makes its keys, and gets everything back without the app, Google or Cloudflare.
 *
 *   node scripts/outside-copy.mjs keys             a new pair of keys
 *   node scripts/outside-copy.mjs fetch <folder>   downloads and decrypts the whole copy
 *
 * `fetch` asks for the storage's address and access key and for the recovery key, unless they are in
 * the environment (COPY_URL, COPY_REGION, COPY_KEY_ID, COPY_KEY_SECRET, COPY_RECOVERY_KEY). Run
 * again, it goes on where it stopped. The folder holds members' names and addresses: keep it on
 * your own computer and delete it afterwards. Needs Node 22.18 or newer.
 */
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { newKeys, openBox } from '../src/lib/server/outside-copy/box.ts';
import { CONTENTS } from '../src/lib/server/outside-copy/contents.ts';
import { outsideStorage } from '../src/lib/server/outside-copy/storage.ts';

const [command, target] = process.argv.slice(2);

if (command === 'keys') {
	const keys = await newKeys();
	console.log(`For the app (pnpm secret COPY_PUBLIC_KEY):\n  ${keys.publicKey}\n`);
	console.log(`Recovery key, for people only:\n  ${keys.recoveryKey}\n`);
	console.log('Print the recovery key or keep it in two password managers. Never put it into the app, Google\nDrive or this repository. Without it nobody can read the copy, and there is no second one.');
} else if (command === 'fetch' && target) {
	await fetchCopy(resolve(target)).catch((cause) => {
		console.error(`\n${cause instanceof Error ? cause.message : cause}`);
		process.exitCode = 1;
	});
} else {
	console.error('node scripts/outside-copy.mjs keys\nnode scripts/outside-copy.mjs fetch <folder>');
	process.exitCode = 1;
}

async function settings() {
	const questions = [
		['COPY_URL', "The storage's address with the bucket (https://…): "],
		['COPY_REGION', 'Its region (Enter for us-east-1): '],
		['COPY_KEY_ID', 'Access key, id: '],
		['COPY_KEY_SECRET', 'Access key, secret: '],
		['COPY_RECOVERY_KEY', 'Recovery key: ']
	];
	const lines = createInterface({ input: process.stdin, output: process.stdout });
	const answers = {};
	for (const [name, question] of questions) answers[name] = (process.env[name] ?? (await lines.question(question))).trim();
	lines.close();
	return answers;
}

async function fetchCopy(folder) {
	const { COPY_URL: url, COPY_REGION: region, COPY_KEY_ID: keyId, COPY_KEY_SECRET: secret, COPY_RECOVERY_KEY: recoveryKey } = await settings();
	const storage = outsideStorage({ url, region: region || 'us-east-1', keyId, secret });
	const open = async (name) => {
		const box = await storage.get(name);
		if (!box) throw new Error(`${name} is missing in the storage.`);
		return openBox(box, name, recoveryKey);
	};

	const contents = JSON.parse(new TextDecoder().decode(await open(CONTENTS)));
	if (contents.version !== 1) throw new Error('This copy is from a newer version of the app: use its scripts/outside-copy.mjs.');
	console.log(`Copy from ${contents.at}: the data and ${contents.files.length} files`);

	mkdirSync(folder, { recursive: true });
	if (readdirSync(folder).length && !existsSync(join(folder, 'inhalt.json'))) throw new Error('The folder has other things in it. Take an empty one.');
	const files = withLocalPaths(contents.files);
	writeFileSync(join(folder, 'inhalt.json'), JSON.stringify({ at: contents.at, files: files.map(({ path, local, bytes }) => ({ path, local, bytes })) }, null, '\t'));
	writeFileSync(join(folder, 'daten.json'), await open(contents.data));

	let done = 0;
	let broken = 0;
	for (const file of files) {
		const to = join(folder, ...file.local.split('/'));
		if (!(existsSync(to) && statSync(to).size === file.bytes)) {
			try {
				const pieces = [];
				for (let i = 0; i < file.pieces; i++) pieces.push(await open(`${file.name}.${i}`));
				mkdirSync(dirname(to), { recursive: true });
				writeFileSync(to, Buffer.concat(pieces));
			} catch (cause) {
				broken++;
				console.error(`\n${file.path}: ${cause.message}`);
			}
		}
		if (++done % 25 === 0 || done === files.length) process.stdout.write(`\r${done} of ${files.length}`);
	}
	console.log(broken ? `\n${broken} file(s) could not be fetched, see above. Run it again to try only those.` : '\nEverything is there.');
	console.log(`Next: node scripts/test-restore.mjs "${folder}"`);
	if (broken) process.exitCode = 1;
}

/** Paths every system can write: Drive allows characters Windows doesn't, and two files with one name. */
function withLocalPaths(files) {
	const taken = new Set();
	return files.map((file) => {
		// eslint-disable-next-line no-control-regex
		const parts = file.path.split('/').map((part) => part.replace(/[\\:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '_');
		const path = parts.join('/');
		const dot = path.lastIndexOf('.') > path.lastIndexOf('/') ? path.lastIndexOf('.') : path.length;
		let local = path;
		for (let n = 2; taken.has(local.toLowerCase()); n++) local = `${path.slice(0, dot)} (${n})${path.slice(dot)}`;
		taken.add(local.toLowerCase());
		return { ...file, local };
	});
}
