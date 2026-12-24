import type { PageData } from '../../../routes/fahrten/[id]/$types';

/** What a trip's page (`/fahrten/[id]`) hands to its parts. */
export type TripData = PageData;
export type TripPerson = TripData['signedUp'][number];
