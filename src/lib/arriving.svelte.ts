/** Whether a load sent the value itself or a promise that is still on its way. */
const isPromise = <T>(sent: T | PromiseLike<T>): sent is PromiseLike<T> => typeof (sent as PromiseLike<T> | null)?.then === 'function';

/**
 * A value of a page's load that may come after the page (SvelteKit streams the promises in it):
 * undefined until it is there. When the page loads its data again, the value it had stays until the
 * new one arrives, so nothing flickers; `of` says what it belongs to, and another one starts empty.
 */
export function arriving<T>(sent: () => T | PromiseLike<T>, of: () => unknown = () => null) {
	let last = $state.raw<{ of: unknown; value: T }>();
	$effect(() => {
		const about = of();
		let current = true;
		Promise.resolve(sent()).then(
			(value) => {
				if (current) last = { of: about, value };
			},
			() => {}
		);
		return () => (current = false);
	});
	return {
		get value(): T | undefined {
			const now = sent();
			if (!isPromise(now)) return now;
			return last && last.of === of() ? last.value : undefined;
		}
	};
}
