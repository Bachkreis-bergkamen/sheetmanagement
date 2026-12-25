import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parse } from 'yaml';

/**
 * Test helper: holds an answer against docs/openapi.yaml, which the orchestra's website builds on.
 * Stricter than the file itself: a field that isn't described there is a mistake too, so renaming
 * one fails here before the website misses it.
 */
type Json = Record<string, unknown>;

/** Every object that lists its fields has only those. */
function close(node: unknown): unknown {
	if (Array.isArray(node)) return node.map(close);
	if (!node || typeof node !== 'object') return node;
	const closed: Json = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, close(value)]));
	return closed.type === 'object' && closed.properties && !('additionalProperties' in closed) ? { ...closed, additionalProperties: false } : closed;
}

const spec = close(parse(readFileSync('docs/openapi.yaml', 'utf8'))) as { components: { schemas: Json } };
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema({ $id: 'openapi', ...spec });

/** What is wrong with a value of this schema (`ConcertFeed`), one line each; empty when it fits. */
export function problemsOf(schema: string, value: unknown): string[] {
	const validate = ajv.getSchema(`openapi#/components/schemas/${schema}`);
	if (!validate) throw new Error(`docs/openapi.yaml has no schema ${schema}`);
	// As it travels: without what JSON leaves out.
	void validate(JSON.parse(JSON.stringify(value)));
	return (validate.errors ?? []).map(({ instancePath, message, params }) => `${instancePath || '/'} ${message} ${JSON.stringify(params)}`);
}
