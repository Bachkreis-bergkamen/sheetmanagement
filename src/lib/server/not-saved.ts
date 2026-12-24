import { isHttpError } from '@sveltejs/kit';

/**
 * What a form answers when its save threw. A refusal the write layer explains (sheet-writes.ts:
 * someone changed the row meanwhile, the name is taken or links to nothing; the lock is busy)
 * keeps its status and its reason, since trying the same again wouldn't help. Anything else is
 * logged as `what` and says `failed`.
 *
 *   } catch (cause) {
 *     const { status, message } = notSaved('Saving a loan', cause, t.loans.failed);
 *     return fail(status, { message });
 *   }
 */
export function notSaved(what: string, cause: unknown, failed: string): { status: number; message: string } {
	if (isHttpError(cause)) return { status: cause.status, message: cause.body.message };
	console.error(`${what} failed:`, cause);
	return { status: 503, message: failed };
}
