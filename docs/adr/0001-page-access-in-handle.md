# Access to a Seite is enforced in `handle`, from the page registry

Which feature and which rights open a Seite used to be written down in each route's load (`requireFeature`, `requireRight`) and again in the nav, the app page list, `featureOfPath`, `isPublicPath` and the apps' closed paths; the copies drifted. One registry keyed by SvelteKit's `route.id` now holds it, and `handle` enforces it for every request (loads, data requests, form actions and endpoints alike), because form actions never run a layout load and only `handle` sees them all. A route with no `requireRight` is therefore not open: look up its entry. Routes keep only checks that depend on the record at hand (only a poll's planner may close it), and a test fails when a route has no entry.

## Considered Options

- **Registry describes, routes enforce**, with a test that the two agree: keeps the check next to the code, but leaves two copies to keep in step.
- **A guard in the root `+layout.server.ts`**: skipped by form actions and endpoints, so it can't be the only check.

## Consequences

- SvelteKit never renders the app's error page for an error thrown in `handle` or in the root layout, only its static fallback. So `handle` renders a refused Seite through `/verweigert/[status]`, a route whose load throws the refusal, at the refused address and with its status. A refused client-side navigation gets a JSON error and loads the page once in full.
- The menu is built from the registry on the server (`#lib/server/nav-groups.ts`) and sent with the root layout's data, so the registry stays out of the browser's JavaScript and its budget. Don't import `#lib/pages.ts` from a component.
