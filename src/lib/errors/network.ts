/**
 * A request that never reached the server (dead spot in the hall, phone waking up, tab closed
 * mid-load) is the network, not the app: Chrome says "Failed to fetch", Firefox "NetworkError
 * when attempting to fetch resource.", Safari "Load failed".
 */
const REQUEST = /^(Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|Network request failed)$/;

/**
 * Chrome's words for the same thing while SvelteKit registers the service worker, or the app looks
 * for a new one. The browser tries again on the next page. A script the server answers wrongly has
 * other endings ("A bad HTTP response code (404) was received …") and stays an error.
 */
const SERVICE_WORKER = /^Failed to (register|update) a ServiceWorker .*: An unknown error occurred when fetching the script\.?$/;

export function isNetworkFailure(error: unknown) {
	return error instanceof TypeError && (REQUEST.test(error.message) || SERVICE_WORKER.test(error.message));
}
