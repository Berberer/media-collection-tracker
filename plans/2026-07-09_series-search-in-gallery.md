# Series Title Search in Gallery

## Problem Statement

Users browsing series pages (orphaned, incomplete, completed) have no way to find a specific series by name. With potentially hundreds of entries, users must visually scan the entire grid to locate a particular series.

## Solution

Add a search input to the `SeriesCardsGalleryComponent` that filters series by title using case-insensitive substring matching with a minimum 3-character requirement. The search input sits inline within the existing media-type filter tab bar at the bottom of the gallery, separated by a vertical bar. A third empty-state message is shown when a search (optionally combined with a media-type filter) produces no results.

## User Stories

1. As a user, I want to search series by typing part of the title, so that I can quickly find a specific series without scrolling through the entire gallery.
2. As a user, I want the search to only activate after I've typed at least 3 characters, so that short/trivial inputs don't filter out most of my collection unnecessarily.
3. As a user, I want the search input's placeholder to explain the 3-character minimum, so that I understand why short queries return all results.
4. As a user, I want to combine search with the existing media-type filter, so that I can narrow results by both name and media type simultaneously.
5. As a user, I want to see a dedicated "no results" message when my search query (optionally combined with a media-type filter) produces no matches, so that I know the filter is working but no series match my criteria.
6. As a user, I want the search input to be part of the bottom sticky tab bar alongside the media-type tabs, so that both filtering controls are in the same predictable location.

## Implementation Decisions

- **Search location**: The search input lives inside `SeriesCardsGalleryComponent` itself (not in the pages that use it), since the component already owns the `filteredSeries` filtering logic.
- **Matching logic**: Case-insensitive substring match on the series `name` property. Only performed when the input is 3 or more characters.
- **Minimum character requirement**: Enforced in the `filteredSeries` computed — if `searchText().length < 3`, the search filter is skipped regardless of what's typed.
- **Placeholder text**: A new i18n key (`components.series.series-cards-gallery.search-placeholder`) communicates the 3-character minimum to the user.
- **Empty-state message priority** (when multiple filters are active and no results found):
  1. Search-specific message (`components.series.series-cards-gallery.no-series-for-search-message`)
  2. Media-type filter message (`noSeriesForFilterTypeMessage` input)
  3. No-series-at-all message (`noSeriesMessage` input)
- **UI placement**: An `<input>` element inside the existing `.tabs.tabs-box` sticky bar, placed to the right of the "All" tab, separated from it by a vertical bar (`|`). The bar naturally grows wider to accommodate the input.
- **Component inputs**: Add a new `@Input()` / `input()` for `noSeriesForSearchMessage: string` (required).
- **Component template**: The empty-state `@else` branch checks if `searchText().length >= 3 && filteredSeries().length === 0` to decide which message to show.
- **PocketBase / API**: No backend changes — search is purely client-side on already-loaded data.

## Testing Decisions

- The `filteredSeries` computed is the core behavior to test: verify that it correctly filters by search text (substring, case-insensitive), by media type, and by the combination of both.
- Minimum 3-character requirement should be tested (2-character input returns everything).
- Behavior with empty/null search text should return all series matching the media type filter.
- Empty-state message selection logic should be tested for priority order.
- Prior art exists in `*.spec.ts` files under the features layer (e.g., state tests using `NgxsModule.forRoot()`); the filtering logic here is pure computation with no dependencies, so it can be tested with simple unit tests on the component class.

## Implementation Tasks

[x] **T1 - Add i18n keys for search placeholder and no-search-results message**: Add `components.series.series-cards-gallery.search-placeholder` and `components.series.series-cards-gallery.no-series-for-search-message` to both the English and German translation files, using the exact wording from Further Notes. No code references the keys yet, so the build stays green.

[x] **T2 - Add search text state and filter to `filteredSeries`**: Add a `searchText` signal to `SeriesCardsGalleryComponent` and extend the `filteredSeries` computed to apply a case-insensitive substring match on the series `name` in addition to the existing media-type filter, skipping the search filter entirely when the trimmed input is shorter than 3 characters. Add unit tests for the component class covering substring matching, case-insensitivity, the 3-character minimum (2 characters returns everything), empty search text, and the combination of search with a media-type filter. The existing template renders unchanged results because `searchText` still defaults to an empty string.

[x] **T3 - Render the search input in the sticky tab bar**: Place an `<input>` bound to `searchText` inside the existing `.tabs.tabs-box` sticky bar, to the right of the "All" tab and separated from it by a vertical bar, using the T1 placeholder key via the translate pipe. Typing in the input now filters the gallery live.

- _Deviation_: the input uses a signal-forms `form` (`[formField]="searchForm.searchText"`) over a `searchFormData` signal instead of a `[value]`/`(input)` pair over a bare `searchText` signal, so the DOM value is written back only when the control value actually changes and the caret stays put. The 3-character minimum and the normalised query live in one `activeSearchQuery` computed shared by `filteredSeries` and `emptyStateMessage`, rather than being re-derived in each.

[x] **T4 - Add the search empty-state message and wire it through all gallery consumers**: Add the required `noSeriesForSearchMessage` input to `SeriesCardsGalleryComponent`, move the empty-state message selection into a computed that resolves in priority order (search message when at least 3 characters are entered and no results match, then the media-type filter message, then the no-series-at-all message), and render that computed in the template's empty branch. Add unit tests for the priority order of the empty-state message. Pass the new input from all three consumers — the incomplete, orphaned, and completed series pages — so that the build stays green.

- _Deviation_: the computed is named `emptyStateMessage` and uses the **trimmed** `searchText().length >= 3` (rather than the raw length) so it matches the minimum-length rule in `filteredSeries` from T2 — a query of only spaces never counts as an active search.

## Out of Scope

- Server-side / API search — all filtering is client-side.
- Search by tag, abbreviation, or other series properties — title only.
- Debounced search input — filtering happens synchronously on every keystroke (data is in-memory).
- Fuzzy search or typo tolerance — simple substring is sufficient for this use case.

## Further Notes

- The search input placeholder key in `en.json` should read: `"Search (min. 3 characters)"`.
- The German placeholder key in `de.json` should read: `"Suche (min. 3 Zeichen)"`.
- The search-specific empty-state message key in `en.json` should read: `"No series match your search"`.
- The German search-specific empty-state message key in `de.json` should read: `"Keine Serien entsprechen deiner Suche"`.
