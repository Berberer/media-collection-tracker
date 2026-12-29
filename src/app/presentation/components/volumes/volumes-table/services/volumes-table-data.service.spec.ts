import { TestBed } from '@angular/core/testing';

import { LabeledGroup } from '../../../../../core/typing-utilities/labeled-group';
import { SeriesMediaTypes } from '../../../../../features/series/model/media-type.model';
import { SeriesModel } from '../../../../../features/series/model/series.model';
import { VolumeModel } from '../../../../../features/volumes/model/volume.model';
import { SortDirection } from '../../../core/sort-button/sort-button.component';
import { SortableColumn, VolumesTableDataService } from './volumes-table-data.service';

describe('VolumesTableDataService', () => {
  let service: VolumesTableDataService;

  const seriesA = new SeriesModel({
    id: 'series-a',
    name: 'Series A',
    abbreviation: 'SA',
    singleVolume: false,
    completed: false,
    mediaType: SeriesMediaTypes.SeriesMediaType.BOOK,
    highestVolumeNumber: null,
    seriesTags: [],
  });

  const seriesB = new SeriesModel({
    id: 'series-b',
    name: 'Series B',
    abbreviation: 'SB',
    singleVolume: false,
    completed: false,
    mediaType: SeriesMediaTypes.SeriesMediaType.BOOK,
    highestVolumeNumber: null,
    seriesTags: [],
  });

  const createVolume = (id: string, series: SeriesModel, sequenceNumber: number): VolumeModel =>
    new VolumeModel({
      id,
      series,
      sequenceNumber,
      shoppingLink: null,
      releaseDate: null,
      inDelivery: false,
      purchaseDate: null,
      volumeTags: [],
    });

  const volumeA1 = createVolume('volume-a1', seriesA, 1);
  const volumeA2 = createVolume('volume-a2', seriesA, 2);
  const volumeB1 = createVolume('volume-b1', seriesB, 1);

  const groupLabels = (): (string | null)[] =>
    service.filteredAndSortedVolumeGroups().map((g) => g.label);

  const groupItemIds = (label: string | null): string[] => {
    const group = service.filteredAndSortedVolumeGroups().find((g) => g.label === label);
    return group !== undefined ? group.items.map((v) => v.id) : [];
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [VolumesTableDataService],
    });

    service = TestBed.inject(VolumesTableDataService);
  });

  describe('flat input', () => {
    it('should normalize a flat list into a single unnamed group', () => {
      service.initialize([volumeA1, volumeB1], [], null, null);

      expect(service.filteredAndSortedVolumeGroups()).toEqual([
        { label: null, items: [volumeA1, volumeB1] },
      ]);
    });

    it('should sort the volumes of the unnamed group', () => {
      service.initialize([volumeA1, volumeA2], [], null, null);
      service.updateSort(SortableColumn.SEQUENCE_NUMBER, SortDirection.DESC);

      expect(groupItemIds(null)).toEqual(['volume-a2', 'volume-a1']);
    });

    it('should filter the volumes of the unnamed group by series name', () => {
      service.initialize([volumeA1, volumeB1], [], null, null);
      service.toggleSeriesFilter('Series A');

      expect(groupItemIds(null)).toEqual(['volume-a1']);
    });

    it('should omit the group when filtering removes all volumes', () => {
      service.initialize([volumeA1], [], null, null);
      service.toggleSeriesFilter('Series B');

      expect(service.filteredAndSortedVolumeGroups()).toEqual([]);
    });

    it('should produce no groups for an empty flat input', () => {
      service.initialize([], [], null, null);

      expect(service.filteredAndSortedVolumeGroups()).toEqual([]);
    });
  });

  describe('grouped input', () => {
    const beingDelivered: LabeledGroup<VolumeModel> = {
      label: 'Being Delivered',
      items: [volumeA1, volumeA2],
    };
    const preordered: LabeledGroup<VolumeModel> = {
      label: 'Preordered',
      items: [volumeB1],
    };

    it('should keep the labeled groups in their given order', () => {
      service.initialize([beingDelivered, preordered], [], null, null);

      expect(groupLabels()).toEqual(['Being Delivered', 'Preordered']);
    });

    it('should sort the volumes within each group without mixing the groups', () => {
      service.initialize([beingDelivered, preordered], [], null, null);
      service.updateSort(SortableColumn.SEQUENCE_NUMBER, SortDirection.DESC);

      expect(groupItemIds('Being Delivered')).toEqual(['volume-a2', 'volume-a1']);
      expect(groupItemIds('Preordered')).toEqual(['volume-b1']);
      expect(groupLabels()).toEqual(['Being Delivered', 'Preordered']);
    });

    it('should filter the volumes within each group', () => {
      service.initialize([beingDelivered, preordered], [], null, null);
      service.toggleSeriesFilter('Series A');

      expect(groupItemIds('Being Delivered')).toEqual(['volume-a1', 'volume-a2']);
      expect(groupItemIds('Preordered')).toEqual([]);
    });

    it('should omit a group that is empty in the input', () => {
      service.initialize([beingDelivered, { label: 'Preordered', items: [] }], [], null, null);

      expect(groupLabels()).toEqual(['Being Delivered']);
    });

    it('should omit a group that becomes empty after filtering', () => {
      service.initialize([beingDelivered, preordered], [], null, null);
      service.toggleSeriesFilter('Series A');

      expect(groupLabels()).toEqual(['Being Delivered']);
    });

    it('should list the series names of all groups for filtering', () => {
      service.initialize([beingDelivered, preordered], [], null, null);

      expect(service.availableSeriesNames()).toEqual(['Series A', 'Series B']);
    });
  });
});
