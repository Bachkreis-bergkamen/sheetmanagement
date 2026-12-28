type Lock = { release: () => Promise<void> };

/** Keeps the screen on while music is open, where the browser allows it; returns what ends it. */
export function keepAwake(): (() => void) | undefined {
	const wake = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Lock> } }).wakeLock;
	if (!wake) return;
	let lock: Lock | null = null;
	const take = () => {
		if (document.visibilityState === 'visible') wake.request('screen').then((next) => (lock = next), () => {});
	};
	take();
	document.addEventListener('visibilitychange', take);
	return () => {
		document.removeEventListener('visibilitychange', take);
		lock?.release().catch(() => {});
	};
}
