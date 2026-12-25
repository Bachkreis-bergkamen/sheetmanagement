import { env } from 'cloudflare:workers';
import { getArchiveIndex } from '../archive-index.ts';
import type { DriveIndex, IndexedFile } from '../drive-index.ts';
import { GoogleApiError } from '../google/client.ts';
import { downloadFile } from '../google/drive.ts';
import { getGoogle } from '../services.ts';

/** What the copy outside (#639) holds besides the data: the scans in Drive and every image in R2. */

export interface SourceFile {
	id: string;
	/** Changes with the content. */
	version: string;
	path: string;
	bytes: number;
	/** Null when the file is gone by now. */
	read(offset: number, length: number): Promise<Uint8Array | null>;
}

/** The part of R2 that listing and reading needs. */
export interface PhotoBucket {
	list(options: { cursor?: string }): Promise<{ objects: { key: string; etag: string; size: number }[]; truncated: boolean; cursor?: string }>;
	get(key: string, options: { range: { offset: number; length: number } }): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
}

/** Google's own documents and shortcuts have no content to download. */
const hasContent = (file: IndexedFile): file is IndexedFile & { size: number } => !!file.size && !file.mimeType.startsWith('application/vnd.google-apps');

export function scansIn(index: Pick<DriveIndex, 'pieces' | 'categoryFiles'>): { file: IndexedFile & { size: number }; path: string }[] {
	const placed = [
		...index.pieces.flatMap((piece) => piece.files.map((file) => ({ file, folders: [piece.category, piece.name, file.subfolder] }))),
		...index.categoryFiles.flatMap(({ category, files }) => files.map((file) => ({ file, folders: [category] })))
	];
	// A "/" in a name isn't a folder.
	const clean = (part: string) => part.replace(/\//g, '∕');
	return placed.flatMap(({ file, folders }) =>
		hasContent(file) ? [{ file, path: ['Noten', ...folders.filter((part): part is string => !!part), file.name].map(clean).join('/') }] : []
	);
}

async function scans(): Promise<SourceFile[]> {
	const { value: index } = await getArchiveIndex();
	const { client } = getGoogle();
	return scansIn(index).map(({ file, path }) => ({
		id: `drive:${file.id}`,
		version: file.modifiedTime ?? '',
		path,
		bytes: file.size,
		async read(offset, length) {
			try {
				const response = await downloadFile(client, file.id, `bytes=${offset}-${offset + length - 1}`);
				return new Uint8Array(await response.arrayBuffer());
			} catch (cause) {
				if (cause instanceof GoogleApiError && cause.status === 404) return null;
				throw cause;
			}
		}
	}));
}

export async function images(bucket: PhotoBucket): Promise<SourceFile[]> {
	const files: SourceFile[] = [];
	let cursor: string | undefined;
	do {
		const page = await bucket.list({ cursor });
		files.push(
			...page.objects.map(({ key, etag, size }) => ({
				id: `photo:${key}`,
				version: etag,
				path: `Fotos/${key}`,
				bytes: size,
				async read(offset: number, length: number) {
					const object = await bucket.get(key, { range: { offset, length } });
					return object && new Uint8Array(await object.arrayBuffer());
				}
			}))
		);
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	return files;
}

export async function sourceFiles(): Promise<SourceFile[]> {
	const bucket = (env as { PHOTOS?: PhotoBucket }).PHOTOS;
	const [notes, photos] = await Promise.all([scans(), bucket ? images(bucket) : []]);
	return [...new Map([...notes, ...photos].filter(({ bytes }) => bytes > 0).map((file) => [file.id, file])).values()];
}
