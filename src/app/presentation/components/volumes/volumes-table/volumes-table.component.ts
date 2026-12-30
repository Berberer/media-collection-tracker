import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArrowPathSolid,
  heroArrowRightEndOnRectangleSolid,
  heroCalendarDaysSolid,
  heroFunnelSolid,
  heroPencilSolid,
  heroShoppingCartSolid,
  heroTrashSolid,
  heroXMarkSolid,
} from '@ng-icons/heroicons/solid';
import { TranslatePipe } from '@ngx-translate/core';

import { SeriesModel } from '../../../../features/series/model/series.model';
import { VolumeTagModel } from '../../../../features/tags/model/volume-tag.model';
import { VolumeModel } from '../../../../features/volumes/model/volume.model';
import { SortButtonComponent, SortDirection } from '../../core/sort-button/sort-button.component';
import { SeriesBadgeComponent } from '../../series/series-badge/series-badge.component';
import { TagAssignmentComponent } from '../../tags/tag-assignment/tag-assignment.component';
import { TagBadgeComponent } from '../../tags/tag-badge/tag-badge.component';
import {
  SortableColumn,
  VolumesTableDataService,
  VolumesTableInput,
} from './services/volumes-table-data.service';

export enum VolumeViewMode {
  PURCHASED = 'PURCHASED',
  NOT_PURCHASED = 'NOT_PURCHASED',
  COLLECTED = 'COLLECTED',
  SERIES_DETAILS = 'SERIES_DETAILS',
}

@Component({
  selector: 'app-volumes-table',
  templateUrl: './volumes-table.component.html',
  styleUrl: './volumes-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    TranslatePipe,
    NgIcon,
    SeriesBadgeComponent,
    TagAssignmentComponent,
    TagBadgeComponent,
    SortButtonComponent,
  ],
  providers: [
    VolumesTableDataService,
    provideIcons({
      heroArrowPathSolid,
      heroCalendarDaysSolid,
      heroShoppingCartSolid,
      heroArrowRightEndOnRectangleSolid,
      heroPencilSolid,
      heroTrashSolid,
      heroFunnelSolid,
      heroXMarkSolid,
    }),
  ],
})
export class VolumesTableComponent {
  private readonly dataService = inject(VolumesTableDataService);

  readonly volumes = input.required<VolumesTableInput>();
  readonly volumeTags = input.required<readonly VolumeTagModel[]>();
  readonly defaultSortColumn = input<SortableColumn | null>(null);
  readonly defaultSortDirection = input<SortDirection | null>(null);
  readonly viewMode = input.required<VolumeViewMode>();

  readonly volumeTagAdded = output<{
    volume: VolumeModel;
    tag: VolumeTagModel;
  }>();
  readonly volumeTagRemoved = output<{
    volume: VolumeModel;
    tag: VolumeTagModel;
  }>();
  readonly volumeMarkedAsPurchased = output<VolumeModel>();
  readonly volumeMarkedAsDelivered = output<VolumeModel>();
  readonly volumeEdited = output<VolumeModel>();
  readonly volumeDeleted = output<VolumeModel>();
  readonly seriesViewDetails = output<SeriesModel>();

  readonly sortDirections = this.dataService.sortDirections;
  readonly sortingApplied = this.dataService.sortingApplied;
  readonly filteredSeriesNames = this.dataService.filteredSeriesNames;
  readonly filteredTagIds = this.dataService.filteredTagIds;
  readonly filterApplied = this.dataService.filterApplied;
  readonly availableSeriesNames = this.dataService.availableSeriesNames;
  readonly availableTags = this.dataService.availableTags;
  readonly filteredAndSortedVolumeGroups = this.dataService.filteredAndSortedVolumeGroups;

  /** Number of table columns a group header row spans, depending on the visible columns. */
  readonly groupHeaderColspan = computed(() => {
    const mode = this.viewMode();
    const showsSeriesName =
      mode === VolumeViewMode.PURCHASED || mode === VolumeViewMode.NOT_PURCHASED;
    const showsPurchaseDate = mode !== VolumeViewMode.NOT_PURCHASED;
    return 4 + (showsSeriesName ? 1 : 0) + (showsPurchaseDate ? 1 : 0);
  });

  readonly SortableColumn = SortableColumn;
  readonly VolumeViewMode = VolumeViewMode;

  readonly updateSort = this.dataService.updateSort.bind(this.dataService);
  readonly toggleSeriesFilter = this.dataService.toggleSeriesFilter.bind(this.dataService);
  readonly toggleTagFilter = this.dataService.toggleTagFilter.bind(this.dataService);
  readonly resetFilters = this.dataService.resetFilters.bind(this.dataService);
  readonly resetSort = this.dataService.resetSort.bind(this.dataService);

  constructor() {
    effect(() => {
      this.dataService.initialize(
        this.volumes(),
        this.volumeTags(),
        this.defaultSortColumn(),
        this.defaultSortDirection(),
      );
    });
  }

  onVolumeTagAdded(volume: VolumeModel, tag: VolumeTagModel): void {
    this.volumeTagAdded.emit({ volume, tag });
  }

  onVolumeTagRemoved(volume: VolumeModel, tag: VolumeTagModel): void {
    this.volumeTagRemoved.emit({ volume, tag });
  }

  /**
   * Whether the volume has a release date in the future, in which case
   * marking it as purchased creates a preorder and the button shows the
   * calendar icon instead of the shopping cart.
   */
  hasFutureReleaseDate(volume: VolumeModel): boolean {
    return volume.releaseDate !== null && volume.releaseDate > new Date();
  }
}
