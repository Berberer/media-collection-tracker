import { computed, Service, signal } from '@angular/core';

import { LabeledGroup } from '../../../../../core/typing-utilities/labeled-group';
import { VolumeTagModel } from '../../../../../features/tags/model/volume-tag.model';
import { VolumeModel } from '../../../../../features/volumes/model/volume.model';
import { SortDirection } from '../../../core/sort-button/sort-button.component';

/**
 * The table's internal, normalized form of a volume group: the single shape the template
 * renders. Callers may pass flat input (see {@link VolumesTableInput}), which the service
 * wraps into one synthetic, headerless group during normalization, so the label is
 * nullable here even though {@link LabeledGroup} (the grouped input shape) always has one.
 * A null label renders no group header row.
 */
export interface VolumeTableGroup {
  label: string | null;
  items: readonly VolumeModel[];
}

/**
 * What the table accepts as input: either a flat list of volumes (rendered as before,
 * without any group header) or a list of labeled groups, each rendered under its own
 * full-width header row. Both shapes are normalized to {@link VolumeTableGroup}s so the
 * template has a single rendering path.
 */
export type VolumesTableInput = readonly VolumeModel[] | readonly LabeledGroup<VolumeModel>[];

export enum SortableColumn {
  SERIES_NAME = 'SERIES_NAME',
  SEQUENCE_NUMBER = 'SEQUENCE_NUMBER',
  RELEASE_DATE = 'RELEASE_DATE',
  PURCHASE_DATE = 'PURCHASE_DATE',
}

@Service()
export class VolumesTableDataService {
  readonly volumeGroups = signal<readonly VolumeTableGroup[]>([]);
  readonly volumeTags = signal<readonly VolumeTagModel[]>([]);

  readonly sortColumn = signal<SortableColumn | null>(null);
  readonly sortDirections = signal<Record<SortableColumn, SortDirection>>({
    [SortableColumn.SERIES_NAME]: SortDirection.NONE,
    [SortableColumn.SEQUENCE_NUMBER]: SortDirection.NONE,
    [SortableColumn.RELEASE_DATE]: SortDirection.NONE,
    [SortableColumn.PURCHASE_DATE]: SortDirection.NONE,
  });

  readonly filteredSeriesNames = signal<Set<string>>(new Set());
  readonly filteredTagIds = signal<Set<string>>(new Set());

  readonly sortingApplied = computed<boolean>(
    () =>
      this.sortColumn() !== null &&
      this.sortDirections()[this.sortColumn()!] !== SortDirection.NONE,
  );

  readonly filterApplied = computed<boolean>(
    () => this.filteredSeriesNames().size > 0 || this.filteredTagIds().size > 0,
  );

  readonly availableSeriesNames = computed(() => {
    const names = new Set(
      this.volumeGroups().flatMap((group) => group.items.map((v) => v.series.name)),
    );
    return Array.from(names).sort();
  });

  readonly availableTags = computed(() => {
    return [...this.volumeTags()].sort((a, b) => a.label.localeCompare(b.label));
  });

  readonly filteredAndSortedVolumeGroups = computed<readonly VolumeTableGroup[]>(() => {
    return (
      this.volumeGroups()
        .map((group) => ({
          label: group.label,
          items: this.filterAndSortVolumes(group.items),
        }))
        // Empty groups render neither header nor rows.
        .filter((group) => group.items.length > 0)
    );
  });

  initialize(
    volumes: VolumesTableInput,
    volumeTags: readonly VolumeTagModel[],
    defaultSortColumn: SortableColumn | null,
    defaultSortDirection: SortDirection | null,
  ): void {
    this.volumeGroups.set(this.normalizeVolumeGroups(volumes));
    this.volumeTags.set(volumeTags);

    if (defaultSortColumn !== null && defaultSortDirection !== null) {
      this.updateSort(defaultSortColumn, defaultSortDirection);
    }
  }

  updateSort(column: SortableColumn, direction: SortDirection): void {
    this.sortColumn.set(column);
    this.sortDirections.set({
      ...{
        [SortableColumn.SERIES_NAME]: SortDirection.NONE,
        [SortableColumn.SEQUENCE_NUMBER]: SortDirection.NONE,
        [SortableColumn.RELEASE_DATE]: SortDirection.NONE,
        [SortableColumn.PURCHASE_DATE]: SortDirection.NONE,
      },
      [column]: direction,
    });
  }

  toggleSeriesFilter(name: string): void {
    this.filteredSeriesNames.update((prev) => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  }

  toggleTagFilter(tagId: string): void {
    this.filteredTagIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(tagId)) {
        next.delete(tagId);
      } else {
        next.add(tagId);
      }
      return next;
    });
  }

  resetFilters(): void {
    this.filteredSeriesNames.set(new Set());
    this.filteredTagIds.set(new Set());
  }

  resetSort(): void {
    this.sortColumn.set(null);
    this.sortDirections.set({
      [SortableColumn.SERIES_NAME]: SortDirection.NONE,
      [SortableColumn.SEQUENCE_NUMBER]: SortDirection.NONE,
      [SortableColumn.RELEASE_DATE]: SortDirection.NONE,
      [SortableColumn.PURCHASE_DATE]: SortDirection.NONE,
    });
  }

  private filterAndSortVolumes(volumes: readonly VolumeModel[]): readonly VolumeModel[] {
    let result = volumes;

    // Filtering
    const seriesFilters = this.filteredSeriesNames();
    if (seriesFilters.size > 0) {
      result = result.filter((v) => seriesFilters.has(v.series.name));
    }

    const tagFilters = this.filteredTagIds();
    if (tagFilters.size > 0) {
      result = result.filter((v) => v.volumeTags.some((tag) => tagFilters.has(tag.id)));
    }

    // Sorting
    if (this.sortingApplied()) {
      const column = this.sortColumn()!;
      const direction = this.sortDirections()[column];

      result = [...result].sort((a, b) => {
        if (column === SortableColumn.SERIES_NAME) {
          const compareName = a.series.name.localeCompare(b.series.name);
          if (compareName !== 0) {
            return direction === SortDirection.ASC ? compareName : -compareName;
          }
        } else if (column === SortableColumn.SEQUENCE_NUMBER) {
          const compareNumber = a.sequenceNumber - b.sequenceNumber;
          if (compareNumber !== 0) {
            return direction === SortDirection.ASC ? compareNumber : -compareNumber;
          }
        } else if (column === SortableColumn.RELEASE_DATE) {
          return this.compareDates(a.releaseDate, b.releaseDate, direction);
        } else if (column === SortableColumn.PURCHASE_DATE) {
          return this.compareDates(a.purchaseDate, b.purchaseDate, direction);
        }

        return 0;
      });
    }

    return result;
  }

  private compareDates(d1: Date | null, d2: Date | null, direction: SortDirection): number {
    // If one has date and other doesn't, the one without date always comes last
    if (d1 !== null && d2 === null) return -1;
    if (d1 === null && d2 !== null) return 1;

    if (d1 !== null && d2 !== null && d1.getTime() !== d2.getTime()) {
      const compareDate = d1.getTime() - d2.getTime();
      return direction === SortDirection.ASC ? compareDate : -compareDate;
    }

    return 0;
  }

  /**
   * Distinguishes the two {@link VolumesTableInput} shapes by their first element:
   * labeled groups carry an `items` field, volumes do not. An empty input is treated as
   * flat (it normalizes to one headerless group that the filtering step then drops).
   */
  private isLabeledGroups(
    volumes: VolumesTableInput,
  ): volumes is readonly LabeledGroup<VolumeModel>[] {
    return volumes.length > 0 && 'items' in volumes[0];
  }

  /**
   * Normalizes both input shapes into {@link VolumeTableGroup}s so that filtering,
   * sorting, and the template deal with exactly one shape.
   */
  private normalizeVolumeGroups(volumes: VolumesTableInput): readonly VolumeTableGroup[] {
    if (this.isLabeledGroups(volumes)) {
      return volumes;
    }

    // Flat input becomes a single headerless group (null label renders no header row).
    return [{ label: null, items: [...volumes] }];
  }
}
