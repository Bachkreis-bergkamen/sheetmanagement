/**
 * Workers' answer to a promise shared from a request that has ended before it settled
 * (compatibility flag handle_cross_request_promise_resolution): it can
 * never settle, and a request still waiting for it is rejected with this. An in-flight read
 * shared between visitors then has to be started again by the one still waiting.
 */
export function isCrossRequestError(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error);
	return message.includes('created by a request that has since ended');
}
