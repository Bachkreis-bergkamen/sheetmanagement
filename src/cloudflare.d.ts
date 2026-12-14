// Minimal typing for the Workers runtime module we use. Kept by hand instead of the types
// Cloudflare's Vite plugin generates into .cloudflare/types, which pull the full Workers runtime
// types into type checks.
declare module 'cloudflare:workers' {
	export const env: Record<string, unknown>;
	export function waitUntil(promise: Promise<unknown>): void;
	export abstract class DurableObject<Env = unknown> {
		protected ctx: unknown;
		protected env: Env;
		constructor(ctx: unknown, env: Env);
	}
}

// Enabled by the nodejs_als compatibility flag; the app has no Node type definitions.
declare module 'node:async_hooks' {
	export class AsyncLocalStorage<T> {
		getStore(): T | undefined;
		run<R>(store: T, fn: () => R): R;
	}
}
