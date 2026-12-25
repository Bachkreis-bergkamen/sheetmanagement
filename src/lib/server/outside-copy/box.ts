/**
 * The encryption of the copy outside (#639): the app only has the public key, so it can write the
 * copy but nobody can read it with what's in the app or at the storage; that takes the recovery
 * key, which people keep offline. X25519, HKDF-SHA-256 and AES-256-GCM, all from WebCrypto, so
 * the app (Workers) and scripts/outside-copy.mjs (Node) run the same code. No imports from the app here.
 *
 * A box: "BOX1", the one-time public key (32 bytes), the nonce (12 bytes), the encrypted content.
 * Its name is authenticated too, so one box can't be passed off as another.
 */

const MAGIC = new TextEncoder().encode('BOX1');
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const HEAD_BYTES = MAGIC.length + KEY_BYTES + NONCE_BYTES;
/** What PKCS #8 puts before the 32 bytes of an X25519 private key. */
const PKCS8_HEAD = Uint8Array.from([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20]);

type Bytes = Uint8Array<ArrayBuffer>;

const concat = (...parts: Uint8Array[]): Bytes => {
	const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		all.set(part, at);
		at += part.length;
	}
	return all;
};

const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A key as text (base64url), as bytes; null when it isn't one. */
export function keyBytes(text: string): Bytes | null {
	try {
		const bytes = Uint8Array.from(atob(text.trim().replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
		return bytes.length === KEY_BYTES ? bytes : null;
	} catch {
		return null;
	}
}

function mustBeKey(text: string): Bytes {
	const bytes = keyBytes(text);
	if (!bytes) throw new Error('Not a key: 43 letters and digits, as `node scripts/outside-copy.mjs keys` prints them.');
	return bytes;
}

const publicKey = (bytes: Bytes) => crypto.subtle.importKey('raw', bytes, { name: 'X25519' }, true, []);
const randomPair = async () => (await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits'])) as CryptoKeyPair;
const rawPublic = async (key: CryptoKey): Promise<Bytes> => new Uint8Array((await crypto.subtle.exportKey('raw', key)) as ArrayBuffer);

/** A new pair: the public key for the app, the recovery key for people. */
export async function newKeys(): Promise<{ publicKey: string; recoveryKey: string }> {
	const pair = await randomPair();
	const pkcs8 = new Uint8Array((await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer);
	return { publicKey: toText(await rawPublic(pair.publicKey)), recoveryKey: toText(pkcs8.slice(-KEY_BYTES)) };
}

async function contentKey(mine: CryptoKey, theirs: CryptoKey, oneTime: Bytes, recipient: Bytes, usage: 'encrypt' | 'decrypt') {
	const shared = await crypto.subtle.deriveBits({ name: 'X25519', public: theirs }, mine, 256);
	const material = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
	const info = new TextEncoder().encode('sheetmanagement outside copy v1');
	return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: concat(oneTime, recipient), info }, material, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

export async function sealBox(content: Uint8Array, name: string, recipientKey: string): Promise<Bytes> {
	const recipient = mustBeKey(recipientKey);
	const pair = await randomPair();
	const oneTime = await rawPublic(pair.publicKey);
	const key = await contentKey(pair.privateKey, await publicKey(recipient), oneTime, recipient, 'encrypt');
	const iv = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
	const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) }, key, content as Bytes);
	return concat(MAGIC, oneTime, iv, new Uint8Array(sealed));
}

/** The content again; throws when the key is another one, or the box was changed, cut off or renamed. */
export async function openBox(box: Uint8Array, name: string, recoveryKey: string): Promise<Bytes> {
	if (box.length < HEAD_BYTES || MAGIC.some((byte, i) => box[i] !== byte)) throw new Error(`${name} is not a box of the copy.`);
	const oneTime = new Uint8Array(box.slice(MAGIC.length, MAGIC.length + KEY_BYTES));
	const iv = new Uint8Array(box.slice(MAGIC.length + KEY_BYTES, HEAD_BYTES));
	const mine = await crypto.subtle.importKey('pkcs8', concat(PKCS8_HEAD, mustBeKey(recoveryKey)), { name: 'X25519' }, true, ['deriveBits']);
	// The recipient's public key belongs to the recovery key; WebCrypto gives it out as part of the JWK.
	const { x } = (await crypto.subtle.exportKey('jwk', mine)) as JsonWebKey;
	const key = await contentKey(mine, await publicKey(oneTime), oneTime, mustBeKey(x ?? ''), 'decrypt');
	try {
		return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) }, key, box.slice(HEAD_BYTES) as Bytes));
	} catch {
		throw new Error(`${name} can't be opened: the recovery key is another one, or the file is damaged.`);
	}
}
