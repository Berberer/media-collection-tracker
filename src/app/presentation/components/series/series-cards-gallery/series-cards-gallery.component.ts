import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { SeriesMediaTypes } from '../../../../features/series/model/media-type.model';
import { SeriesModel } from '../../../../features/series/model/series.model';
import { MediaTypeBadgeComponent } from '../../core/media-type-badge/media-type-badge.component';
import { SeriesCardComponent, SeriesViewMode } from '../series-card/series-card.component';

interface SeriesSearchFormData {
  searchText: string;
}

const DEFAULT_SERIES_SEARCH_FORM_DATA: SeriesSearchFormData = { searchText: '' };
const MIN_SEARCH_QUERY_LENGTH = 3;

@Component({
  selector: 'app-series-cards-gallery',
  templateUrl: './series-cards-gallery.component.html',
  styleUrl: './series-cards-gallery.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, SeriesCardComponent, TranslatePipe, MediaTypeBadgeComponent, FormField],
})
export class SeriesCardsGalleryComponent {
  readonly series = input.required<readonly SeriesModel[]>();
  readonly seriesViewMode = input.required<SeriesViewMode>();
  readonly loading = input.required<boolean>();
  readonly noSeriesMessage = input.required<string>();
  readonly noSeriesForFilterTypeMessage = input.required<string>();
  readonly noSeriesForSearchMessage = input.required<string>();

  readonly addVolume = output<SeriesModel>();
  readonly editSeries = output<SeriesModel>();
  readonly markCompleted = output<SeriesModel>();
  readonly deleteSeries = output<SeriesModel>();
  readonly viewDetails = output<SeriesModel>();

  readonly selectedMediaType = signal<SeriesMediaTypes.SeriesMediaType | null>(null);

  readonly searchFormData = signal<SeriesSearchFormData>(DEFAULT_SERIES_SEARCH_FORM_DATA);
  readonly searchForm = form(this.searchFormData);

  readonly filteredSeries = computed(() => {
    const mediaTypeFilter = this.selectedMediaType();
    const searchQuery = this.activeSearchQuery();

    return this.series().filter((series) => {
      if (mediaTypeFilter !== null && series.mediaType !== mediaTypeFilter) {
        return false;
      }

      return searchQuery === null || series.name.toLowerCase().includes(searchQuery);
    });
  });

  readonly emptyStateMessage = computed(() => {
    if (this.activeSearchQuery() !== null && this.filteredSeries().length === 0) {
      return this.noSeriesForSearchMessage();
    }

    return this.selectedMediaType() === null
      ? this.noSeriesMessage()
      : this.noSeriesForFilterTypeMessage();
  });

  private readonly activeSearchQuery = computed<string | null>(() => {
    const searchQuery = this.searchFormData().searchText.trim().toLowerCase();

    return searchQuery.length >= MIN_SEARCH_QUERY_LENGTH ? searchQuery : null;
  });

  readonly SeriesMediaType = SeriesMediaTypes.SeriesMediaType;

  onMediaTypeFilterChange(mediaType: SeriesMediaTypes.SeriesMediaType | null): void {
    this.selectedMediaType.set(mediaType);
  }
}
