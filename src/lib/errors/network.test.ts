import { describe, expect, it } from 'vitest';
import { isNetworkFailure } from './network.ts';

const worker = (action: string, reason: string) =>
	new TypeError(`Failed to ${action} a ServiceWorker for scope ('https://noten.example.org/') with script ('https://noten.example.org/service-worker.js'): ${reason}`);

describe('isNetworkFailure', () => {
	it('knows each browser\'s words for a dropped request', () => {
		for (const message of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed']) {
			expect(isNetworkFailure(new TypeError(message))).toBe(true);
		}
	});

	it('knows a service worker script that could not be fetched', () => {
		expect(isNetworkFailure(worker('register', 'An unknown error occurred when fetching the script.'))).toBe(true);
		expect(isNetworkFailure(worker('update', 'An unknown error occurred when fetching the script.'))).toBe(true);
	});

	it('keeps a broken service worker an error', () => {
		expect(isNetworkFailure(worker('register', 'A bad HTTP response code (404) was received when fetching the script.'))).toBe(false);
		expect(isNetworkFailure(worker('register', 'ServiceWorker script evaluation failed'))).toBe(false);
	});

	it('keeps errors of the app', () => {
		expect(isNetworkFailure(new TypeError('Cannot read properties of undefined'))).toBe(false);
		expect(isNetworkFailure('Failed to fetch')).toBe(false);
	});
});
