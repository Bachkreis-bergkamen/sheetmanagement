import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { formData } from '#lib/testing/form.ts';
import { line, plain, readForm, whole } from './form-schema.ts';

const schema = v.object({ name: v.pipe(line, v.nonEmpty('name')), note: plain, beds: whole(1, 100, 'beds') });

describe('reading a form with a schema', () => {
	it('trims, collapses spaces in a line and reads whole numbers', () => {
		expect(readForm(schema, formData({ name: '  Zimmer   12 ', note: ' a  b ', beds: ' 4 ' }))).toEqual({ values: { name: 'Zimmer 12', note: 'a  b', beds: 4 } });
	});

	it('gives a missing text field as empty', () => {
		expect(readForm(v.object({ note: plain }), formData({}))).toEqual({ values: { note: '' } });
	});

	it('names the first problem by its message', () => {
		expect(readForm(schema, formData({ name: '', beds: '4' }))).toEqual({ problem: 'name' });
		for (const beds of ['0', '101', '2.5', 'vier', '']) expect(readForm(schema, formData({ name: 'Z', beds }))).toEqual({ problem: 'beds' });
	});

	it('refuses a file where text belongs', () => {
		expect('problem' in readForm(schema, formData({ name: new Blob(['x']), beds: '4' }))).toBe(true);
	});
});
