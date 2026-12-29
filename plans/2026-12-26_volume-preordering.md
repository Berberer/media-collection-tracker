# Volume Preordering

## Problem Statement

The tracker has no concept of preordering. When a volume is bought before its release date, it is marked as bought with the same "direct purchase" default as anything already in hand, and the Dashboard's "In Delivery" section shows preordered volumes mixed together with volumes that are genuinely on their way. This makes it hard to see at a glance which purchased volumes will arrive soon (and deserve attention, e.g. a delivery that is late) and which are merely preordered for a future release date. The "bought" terminology also no longer fits, since the Dashboard section that will contain preorders ("In Delivery") mislabels items that have not been delivered at all.

## Solution

Preordering is handled as a derived state: a purchased volume with `inDelivery` set and a release date in the future is a _preorder_; when the release date passes it automatically becomes a regular in-delivery volume — no new data is stored. Concretely, from the user's perspective:

- Marking a volume with a future release date as bought opens the Purchase Method dialog with **Delivery** pre-selected instead of Direct Purchase (still overridable, e.g. for pick-up on release day at a shop).
- The "mark as bought" action on future-release volumes shows a calendar icon instead of the shopping cart, hinting at the time aspect.
- The Dashboard section formerly headed "In Delivery" is renamed **"Purchased"** and renders one table with two group header rows: **"Being Delivered"** (volumes without a release date or whose release date has passed) first, then **"Preordered"**. Empty groups are omitted; the section-wide empty message only appears when nothing is purchased.
- The volume form's "In delivery" checkbox label switches dynamically to **"Preordered"** for volumes with a future release date.
- Across the whole UI, the "bought" terminology is replaced by "purchased".

## User Stories

1. As a collector, I want volumes bought before their release date to default to the Delivery purchase method, so that I don't have to re-select it every time I preorder.
2. As a collector, I want to override the defaulted purchase method to Direct Purchase, so that I can record early pick-up at a shop or digital codes correctly.
3. As a collector, I want the "mark as bought" action on future-release volumes to show a calendar icon, so that I can tell at a glance that marking it will create a preorder rather than a regular purchase.
4. As a collector, I want the Dashboard section for purchased-but-not-arrived volumes headed "Purchased", so that the section name is accurate for volumes that have not been delivered yet.
5. As a collector, I want to see volumes that are actually being delivered grouped separately from volumes that are merely preordered, so that I can focus on the arrivals I expect soonest.
6. As a collector, I want the "Being Delivered" group to appear before the "Preordered" group, so that the volumes I am most likely to interact with are at the top.
7. As a collector, I want a preorder to move from the "Preordered" group to the "Being Delivered" group automatically once its release date has passed, so that the Dashboard stays accurate without manual maintenance.
8. As a collector, I want volumes without a release date that are marked in delivery to count as "Being Delivered", so that missing release dates never strand a volume in the wrong group.
9. As a collector, I want empty groups to be hidden, so that I never see a group header with no volumes under it.
10. As a collector, I want a single "No volumes purchased" message when nothing is purchased and in delivery, so that the empty Dashboard section explains itself.
11. As a collector, I want the volume form's delivery checkbox to be labeled "Preordered" for volumes with a future release date, so that the form describes the volume's actual situation.
12. As a collector, I want the volume form's delivery checkbox to stay labeled "In delivery" when the volume has no future release date, so that the label remains accurate.
13. As a collector, I want the existing "mark as delivered" action to remain available on preordered volumes, so that I can complete a preorder early if it arrives before its release date.
14. As a collector, I want to mark volumes as purchased from any view that offers the action (Dashboard, Missing Volumes), so that the calendar-icon hint appears consistently wherever future-release volumes are listed.
15. As a collector, I want the UI to consistently say "purchased" instead of "bought", so that terminology matches the domain ("purchase date", "purchase method") everywhere.
16. As a collector, I want both English and German translations for all new and renamed strings, so that the app is fully localized.
17. As a developer, I want "preorder" as a derived predicate on the volume status utility, so that every part of the app uses one definition.
18. As a developer, I want the volumes table to support optional grouped rendering via a generic labeled-group type, so that grouped tables can be reused for other domains.
19. As a developer, I want the frontend naming to reflect "purchased" for the not-yet-arrived bucket, with docs distinguishing purchased from collected, so that new contributors are not confused by the two.
20. As a maintainer, I want no PocketBase schema changes for this feature, so that preordering works with the existing collections and requires no migration.

## Implementation Decisions

- **Preorder is derived, never stored.** A volume is a preorder iff it is purchased (`purchaseDate` set), `inDelivery` is true, and its `releaseDate` is set and in the future. The predicate lives as a static method on the volume status utility (`isPreordered`) and is the single source of truth reused by the Dashboard grouping, the volume form label, and the purchase-method default.
- **No schema changes.** The `in_delivery` boolean, the view collections (`in_delivery_series_volumes` etc.), the PocketBase field names, and the mock data stay as they are. The frontend names that mirror the schema 1:1 (`VolumeModel.inDelivery`, the volume form's `inDelivery` field, data-source and repository method names) are deliberately **not** renamed.
- **Feature-layer terminology rename ("bought"/"in delivery" → "purchased"):** the in-delivery use case becomes a _purchased volumes_ use case (fetching the `in_delivery_series_volumes` view), the NGXS action and selectors follow (`Volumes.GetPurchased`, `purchasedVolumes`), and the volume status predicate becomes `shouldBeInPurchasedVolumes`. Doc comments on the use case and the status utility must document that _purchased_ means "bought but not yet arrived" (delivery or preorder) as opposed to _collected_ ("purchased and arrived").
- **Presentation-layer rename:** the table's mark-as-bought output and the pages' handlers become `...MarkedAsPurchased`, and the view-mode enum members `NOT_BOUGHT` → `NOT_PURCHASED` and `IN_DELIVERY` → `PURCHASED`. All call sites across the four pages using the volumes table are updated.
- **Grouped table rendering:** a new generic type `LabeledGroup<T>` (`{ label, items }`) lives in the shared typing utilities. The volumes table's `volumes` input becomes a union of a flat array and an array of labeled groups; the component normalizes both shapes internally (flat input = one unnamed group) so there is a single rendering path and no possibility of conflicting inputs. Group header rows span the full table width; sorting and the shared series/tag filters apply within groups; empty groups (no items) render neither header nor rows. With a flat input the table behaves exactly as before.
- **Dashboard grouping:** the page derives two groups from the purchased volumes — "Being Delivered" first (no release date or past release date), then "Preordered" — and passes them as the grouped input. Only the tracking dashboard uses the purchased view mode; series-details, missing-volumes, and collected-volumes pages are unaffected apart from the renames.
- **Purchase method dialog:** it receives the volume's release date when opened and pre-selects Delivery for future release dates, Direct otherwise. Direct Purchase stays selectable in all cases; the purchase date default is unchanged.
- **Icons:** the "mark as bought/purchased" button shows the hero calendar-days solid icon for volumes with a future release date and the shopping cart otherwise (only in the not-purchased view mode). The "mark as delivered" button keeps the arrow-right-end-on-rectangle icon everywhere. The calendar-days icon is not used anywhere else in the app.
- **Volume form:** the `inDelivery` checkbox label is dynamic — "Preordered" when the form's release date is in the future, "In delivery" otherwise (same future-date predicate, independent of purchase state).
- **i18n:** all renamed and new strings are added to both the English and German translation files, following the existing hierarchical key structure (section header "Purchased", "Mark volume as purchased" tooltip, "Mark Volume as Purchased" dialog title, "No volumes purchased" message, group labels "Being Delivered"/"Preordered", form label "Preordered").

## Testing Decisions

- Tests verify external behavior only: given a volume's field values (purchase date, release date, in-delivery flag), the derived predicates return the right bucket; given grouped data, the table's grouping/normalization produces the right groups and omits empty ones. No testing of internals like private computeds or template structure.
- **Volume status utility** — the primary target: extend the existing spec with cases for `isPreordered` (no purchase date; not in delivery; no release date; past release date; future release date) and the renamed `shouldBeInPurchasedVolumes`. Boundary: release date exactly now vs. future.
- **Volumes state** — update the existing state spec for the renamed action/selectors; no new state logic.
- **Create-volume use case spec** — update references to renamed identifiers only.
- Prior art: the existing unit specs for the volume status utility, volumes state, and the create-volume use case follow the established patterns (pure-function specs and NGXS specs with mocked dependencies) and are the models for the updates.

## Implementation Tasks

[x] **T1 - Add preorder predicate to volume status utility**: Add the `isPreordered` static method (purchased + in delivery + future release date) to the volume status utility and extend its spec with boundary cases (no date, past date, not in delivery, not purchased).

- _Note (2026-12-27)_: The change was already present in the working tree as an uncommitted modification (exact T1 scope: the utility and its spec). Verified against the task, ran the spec (39/39 pass) and lint (clean), then ticked.

[x] **T2 - Rename in-delivery naming to purchased in the features layer**: Rename the in-delivery use case to a purchased-volumes use case, the NGXS action and selectors (`GetInDelivery`/`inDeliveryVolumes` → `GetPurchased`/`purchasedVolumes`), and `shouldBeInInDeliveryVolumes` → `shouldBeInPurchasedVolumes`, keeping schema-mirroring names (`VolumeModel.inDelivery`, repository/data-source methods) unchanged; add doc comments distinguishing purchased from collected; update the affected state and use-case specs.

- _Note (2026-12-27)_: Renaming the action and selector required mechanically updating the identifier references on the tracking-dashboard page (`Volumes.GetPurchased`, `VolumesStateSelectors.purchasedVolumes`) to keep the build green; the page's own signal/handler names (`inDeliveryVolumes$`, `loadingInDeliveryVolumes`, `setUpGetInDeliveryVolumesActionHandlers`) were deliberately left for T7.

[x] **T3 - Add the generic labeled-group type**: Add `LabeledGroup<T>` to the shared typing utilities.

- _Note (2026-12-27)_: Declared as an `interface` rather than a type literal because the project's ESLint rule `@typescript-eslint/consistent-type-definitions` requires it for plain object shapes; the existing typing utilities stay `type` because they are mapped types.

[x] **T4 - Support grouped rendering in the volumes table**:

- _Note (2026-12-27)_: `LabeledGroup.label` is an already-translated display string, not a translation key — the table renders `{{ group.label }}` as-is and stays i18n-free (precedent: pages pass `translate.instant(...)` strings into dumb components, e.g. the confirmation-dialog `prompt`). Change the table's volumes input to the flat-or-grouped union, normalize internally to a single rendering path, render full-width group header rows, omit empty groups, and keep sorting/filtering behavior unchanged for flat input; rename the enum members `NOT_BOUGHT` → `NOT_PURCHASED` and `IN_DELIVERY` → `PURCHASED` and the mark-as-bought output; update the table template's view-mode conditions.
- _Note (2026-12-29)_: Implemented. The renames required mechanically updating the identifier references on the tracking-dashboard, missing-volumes, collected-volumes, and series-details pages/templates to keep the build green (same approach as T2); the pages' own handler names (`onVolumeMarkedAsBought`, `onMarkVolumeAsBought`) were deliberately left for T7, so T5's call-site updates are already covered by this task's mechanical renames — what remains for T5 is the calendar icon. Group normalization/filtering/sorting is tested in a new `volumes-table-data.service.spec.ts` (11 cases). The group header row uses `[attr.colspan]` driven by a `groupHeaderColspan` computed on the component (interpolated `colspan` fails AOT).

[x] **T5 - Calendar icon for future-release volumes**: Show the hero calendar-days icon on the mark-as-purchased button when the volume's release date is in the future, in the not-purchased view mode; update all call sites of the renamed enum members and output across the dashboard, missing-volumes, collected-volumes, and series-details pages.

- _Note (2026-12-29)_: Implemented. The call-site renames were already done by T4's mechanical rename (verified: all four pages bind `(volumeMarkedAsPurchased)` and the renamed enum members), so T5 only added the icon: `heroCalendarDaysSolid` provided and rendered via a `hasFutureReleaseDate(volume)` helper on the table component (pure presentation check; the shared `isPreordered` predicate deliberately not reused here since not-purchased volumes have no purchase date). The pages' own handler names (`onVolumeMarkedAsBought`, `onMarkVolumeAsBought`) remain for T7 as noted in T4.

[x] **T6 - Pre-select delivery in the purchase method dialog for future release dates**: Pass the volume's release date into the dialog when opened from the pages and default the purchase method to Delivery for future release dates, Direct otherwise; Direct remains selectable.

- _Note (2026-12-29)_: Implemented. The dialog changed from `InputlessModalForm` to `ModalForm<PurchaseMethodDialogInputs, …>` (new exported `PurchaseMethodDialogInputs` with `releaseDate: Date | null`); `setInputs` switches the form default to Delivery when the release date is in the future. Both call sites (tracking dashboard, missing volumes — three table bindings, two handlers) pass `{ releaseDate: volume.releaseDate }`. Verified with eslint, prettier and `tsc --noEmit`; no spec covers the dialog or the two pages, and the plan's testing decisions require no new tests for this task.

[x] **T7 - Group the Dashboard's purchased section**:

- _Note (2026-12-27)_: The page translates the group labels before building the groups (`this.translate.instant('…')` for "Being Delivered"/"Preordered"), per the T4 note. Accepted trade-off: like the existing dialog prompts, labels do not re-translate on a runtime language switch, only on re-derivation. Rename the dashboard's handler/loading signals/selector references to purchased, derive the "Being Delivered" (first) and "Preordered" groups from the purchased volumes using the shared predicate, pass them as the grouped table input, and pass the renamed view mode.
- _Note (2026-12-30)_: Implemented. The dashboard's purchased section now uses the page's existing `toSignal` pattern (`purchasedVolumes`) plus a `purchasedVolumeGroups` computed that splits via `VolumeStatusUtils.isPreordered`; empty groups are omitted by the table itself (T4). New translation keys referenced but deliberately not yet added (T9 adds them): `headers.purchased`, `no-volumes-messages.purchased`, `group-labels.being-delivered`, `group-labels.preordered`; the old `headers.in-delivery`/`no-volumes-messages.in-delivery` keys are now unused and get renamed in T9. Also renamed the missing-volumes page's `onMarkVolumeAsBought` → `onMarkVolumeAsPurchased` (and the dashboard handler → `onVolumeMarkedAsPurchased`) — the page-handler renames T4/T5 deferred here; no `AsBought` identifiers remain in the codebase. Verified with eslint, prettier, `tsc --noEmit`, and the volumes-table/ volume-status specs (50/50 pass).

[x] **T8 - Dynamic label in the volume form**: Switch the in-delivery checkbox label to "Preordered" when the form's release date is in the future, "In delivery" otherwise.

- _Note (2026-12-30)_: Implemented. The form component gained a `hasFutureReleaseDate` computed off the form's current `releaseDate` value (independent of purchase state, as planned); the template picks between the existing `components.volumes.volume-form.in-delivery.label` and a new `components.volumes.volume-form.preordered.label` key. The new key is deliberately not yet added to the translation files — T9 adds it (already listed in its scope). Verified with eslint, prettier and `tsc --noEmit`; no spec covers the volume form and the plan's testing decisions require no new tests for this task.

[x] **T9 - Update translations**: Rename and add all English and German keys: "Purchased" section header, "Mark volume as purchased", "Mark Volume as Purchased", "No volumes purchased", group labels "Being Delivered"/"Preordered", and the volume-form "Preordered" label.

- _Note (2026-12-30)_: Implemented in `public/i18n/en.json`/`de.json`. Renames: `tracking-dashboard.headers.in-delivery` → `purchased` ("Purchased"/"Gekauft"), `no-volumes-messages.in-delivery` → `purchased` ("No volumes purchased"/"Keine gekauften Ausgaben"), `volumes-table.mark-volume-bought-tooltip` → `mark-volume-purchased-tooltip` (template reference updated in the same pass). Adds: `tracking-dashboard.group-labels.being-delivered`/`preordered` ("Being Delivered"/"In Zustellung", "Preordered"/"Vorbestellt") and `volume-form.preordered.label` ("Preordered"/"Vorbestellt"); the existing `in-delivery.label` keys stay (T8's dynamic label). Dialog title value changed to "Mark Volume as Purchased"; German title unchanged ("Ausgabe als gekauft markieren" already reads as "purchased"). Verified: JSON parses, prettier, eslint, `tsc --noEmit`; no spec covers the translation files.

[x] **T10 - Verify and clean up**: Run lint, tests, and the production build.

- _Note (2026-12-30)_: Verified: eslint clean, all 13 Jest suites pass (300/300), and the production build (`npm run build` incl. typegen) succeeds; `src/pocketbase-types.ts` regenerated identically. Environment note: `better-sqlite3` had to be rebuilt (`npm rebuild better-sqlite3`) because it was compiled against a different Node ABI than the container's current Node — an environment fix, not a project change.

## Out of Scope

- Any PocketBase schema, view-collection, or field changes (no migration, no new fields).
- New views/buckets: preordered volumes are not split into separate view collections; the existing purchased (in-delivery) view collection continues to serve all purchased-but-not-arrived volumes.
- Changes to the "mark as delivered" flow or icon.
- The Collected, Missing Volumes, and Series Details pages beyond identifier renames and the shared table/icon changes.
- Release-date-aware behavior elsewhere (e.g. upcoming-volume grouping) — untouched.
- Any automated reminder or notification for arriving preorders.

## Further Notes

- The derived design means a preorder needs no user action when its release date passes — the group membership changes automatically on the next load; there is no clock-driven live re-render requirement.
- "Purchased" as a bucket name is deliberately shared with the UI section header; the code documentation (T2) is the contract that distinguishes it from _collected_.
