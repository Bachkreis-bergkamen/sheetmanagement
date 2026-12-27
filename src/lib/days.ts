/** Days as "2026-12-27", counted in UTC so no time zone or summer time shifts them. */

/** The day `days` after `day`; a negative number goes back. */
export function addDays(day: string, days: number): string {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

/** The day `days` before `day`. */
export const daysBefore = (day: string, days: number) => addDays(day, -days);
