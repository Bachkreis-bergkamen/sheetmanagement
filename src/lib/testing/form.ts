/**
 * Test helper: the FormData a form on the page would send. Takes the fields as an object, where a
 * list sends the field once per value (checkboxes, multiple selects), or as [name, value] pairs
 * when the order or a repeated name matters.
 *
 *   formData({ title: 'Probe', groups: ['streicher', 'blaeser'] })
 *   formData([['item', 'Noten'], ['item', 'Pult']])
 */
export type FormFields = Record<string, string | Blob | (string | Blob)[]> | [string, string | Blob][];

export function formData(fields: FormFields): FormData {
	const data = new FormData();
	const entries = Array.isArray(fields) ? fields : Object.entries(fields);
	for (const [name, value] of entries) for (const one of [value].flat()) data.append(name, one);
	return data;
}
