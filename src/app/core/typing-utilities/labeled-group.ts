/**
 * A named group of items, used to render grouped tables (e.g. the volumes table's
 * "Being Delivered" / "Preordered" groups). This is the *grouped input* shape: the label
 * is always a non-empty display string rendered as-is (already translated by the caller).
 * Components that also accept flat input define their own normalized group shape with a
 * nullable label for the synthetic headerless group flat input becomes.
 */
export interface LabeledGroup<T> {
  label: string;
  items: T[];
}
