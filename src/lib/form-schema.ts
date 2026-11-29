import * as v from 'valibot';

/**
 * Reading a form with a Valibot schema instead of `String(form.get(...) ?? '')` by hand. A schema
 * names what each field has to be, and the message of a check is the problem it reports, e.g.
 * `v.integer('beds')`, so an action turns the first one into its own text.
 *
 * Schemas here and in modules that pages import too are marked pure, so a page that never reads a
 * form doesn't load Valibot.
 */

/** A text field as typed: '' when missing, trimmed. */
export const plain = /* @__PURE__ */ v.pipe(v.optional(v.string(), ''), v.trim());

/** A text field as typed, with runs of spaces as one: a name, a title. */
export const line = /* @__PURE__ */ v.pipe(
	plain,
	v.transform((value) => value.replace(/[ \t]+/g, ' '))
);

/** A whole number typed into a field, from `min` to `max`; anything else is `problem`. */
export const whole = <P extends string>(min: number, max: number, problem: P) =>
	v.pipe(plain, v.transform(Number), v.integer(problem), v.minValue(min, problem), v.maxValue(max, problem));

/** The form's fields by name, with the first problem found or the values as the schema made them. */
export function readForm<S extends v.GenericSchema, P extends string = string>(
	schema: S,
	form: FormData
): { values: v.InferOutput<S> } | { problem: P } {
	const result = v.safeParse(schema, Object.fromEntries(form), { abortEarly: true });
	return result.success ? { values: result.output } : { problem: result.issues[0].message as P };
}
