import type { ActionData, PageData } from '../../../routes/kalender/[id]/$types';

/** What the date's page (`/kalender/[id]`) hands to its sections. */
export type DateData = PageData;
/** A date from the calendar, unlike a concert that only the archive knows. */
export type EventData = Extract<PageData, { kind: 'event' }>;
export type Program = PageData['program'];
export type ProgramGroup = Program['groups'][number];
/** The answer to whichever of the page's forms was sent last. */
export type FormResult = ActionData | undefined;
