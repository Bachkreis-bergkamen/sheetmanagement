/**
 * The value itself when it is there within `ms`, else the promise, for a load to stream: what is
 * cached comes with the page, what has to be looked up doesn't hold it up. Never rejects.
 */
export async function within<T>(promise: Promise<T>, ms: number, failed: T): Promise<{ value: T | Promise<T> }> {
	const safe = promise.catch(() => failed);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<{ value: Promise<T> }>((resolve) => (timer = setTimeout(() => resolve({ value: safe }), ms)));
	const first = await Promise.race([safe.then((value) => ({ value })), late]);
	clearTimeout(timer);
	return first;
}
