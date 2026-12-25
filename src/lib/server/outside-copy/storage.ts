/**
 * The storage of the copy outside (#639): any provider that speaks S3 (Backblaze B2, Hetzner,
 * Scaleway, a NAS with MinIO …). Only what the copy needs: put, get and delete, signed with AWS
 * Signature Version 4. No imports from the app: scripts/outside-copy.mjs uses this too.
 */

export interface StorageSettings {
	/** Endpoint and bucket, e.g. "https://s3.eu-central-003.backblazeb2.com/my-bucket"; a folder in it may follow. */
	url: string;
	region: string;
	keyId: string;
	secret: string;
}

export interface OutsideStorage {
	put(name: string, content: Uint8Array): Promise<void>;
	/** Null when there is no such object. */
	get(name: string): Promise<Uint8Array | null>;
	remove(name: string): Promise<void>;
}

const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
export const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

async function hmac(key: ArrayBuffer | Uint8Array, text: string): Promise<ArrayBuffer> {
	const imported = await crypto.subtle.importKey('raw', key as ArrayBuffer, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	return crypto.subtle.sign('HMAC', imported, encoder.encode(text));
}

/** The headers that sign a request without a query. The content isn't part of the signature: the box is authenticated itself. */
export async function signedHeaders(method: string, url: URL, { region, keyId, secret }: Omit<StorageSettings, 'url'>, now = new Date()): Promise<Record<string, string>> {
	const time = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
	const day = time.slice(0, 8);
	const content = 'UNSIGNED-PAYLOAD';
	const signed = 'host;x-amz-content-sha256;x-amz-date';
	const request = [method, url.pathname, '', `host:${url.host}`, `x-amz-content-sha256:${content}`, `x-amz-date:${time}`, '', signed, content].join('\n');
	const scope = `${day}/${region}/s3/aws4_request`;
	let key = await hmac(encoder.encode(`AWS4${secret}`), day);
	for (const part of [region, 's3', 'aws4_request']) key = await hmac(key, part);
	const signature = hex(await hmac(key, ['AWS4-HMAC-SHA256', time, scope, await sha256(request)].join('\n')));
	return {
		'x-amz-content-sha256': content,
		'x-amz-date': time,
		authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${signed}, Signature=${signature}`
	};
}

const TIMEOUT_MS = 60_000;

export function outsideStorage(settings: StorageSettings): OutsideStorage {
	const base = settings.url.replace(/\/+$/, '');
	async function send(method: string, name: string, body?: Uint8Array): Promise<Response> {
		const url = new URL(`${base}/${name}`);
		const response = await fetch(url, {
			method,
			headers: await signedHeaders(method, url, settings),
			...(body ? { body: body as Uint8Array<ArrayBuffer> } : {}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (response.ok || (response.status === 404 && method !== 'PUT')) return response;
		// The provider's code ("SignatureDoesNotMatch", "NoSuchBucket"), never the whole answer: it can repeat the request.
		const code = /<Code>(\w+)<\/Code>/.exec(await response.text().catch(() => ''))?.[1];
		throw new Error(`The storage outside answered ${response.status}${code ? ` ${code}` : ''}`);
	}
	return {
		async put(name, content) {
			await (await send('PUT', name, content)).body?.cancel();
		},
		async get(name) {
			const response = await send('GET', name);
			if (response.status !== 404) return new Uint8Array(await response.arrayBuffer());
			await response.body?.cancel();
			return null;
		},
		async remove(name) {
			await (await send('DELETE', name)).body?.cancel();
		}
	};
}
