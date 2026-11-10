import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';

import { SeriesMediaTypes } from '../../../../features/series/model/media-type.model';
import { SeriesModel } from '../../../../features/series/model/series.model';
import { SeriesViewMode } from '../series-card/series-card.component';
import { SeriesCardsGalleryComponent } from './series-cards-gallery.component';

describe('SeriesCardsGalleryComponent', () => {
  let component: SeriesCardsGalleryComponent;
  let fixture: ComponentFixture<SeriesCardsGalleryComponent>;

  const createSeries = (
    id: string,
    name: string,
    mediaType: SeriesMediaTypes.SeriesMediaType,
  ): SeriesModel =>
    new SeriesModel({
      id,
      name,
      abbreviation: name,
      singleVolume: false,
      completed: false,
      mediaType,
      highestVolumeNumber: null,
      seriesTags: [],
    });

  const allSeries: readonly SeriesModel[] = [
    createSeries('1', 'Dragon Ball', SeriesMediaTypes.SeriesMediaType.BOOK),
    createSeries('2', 'Dragon Quest', SeriesMediaTypes.SeriesMediaType.GAME),
    createSeries('3', 'One Piece', SeriesMediaTypes.SeriesMediaType.BOOK),
    createSeries('4', 'Fullmetal Alchemist', SeriesMediaTypes.SeriesMediaType.SHOW),
  ];

  const filteredNames = (): string[] => component.filteredSeries().map((series) => series.name);

  const setSearchText = (searchText: string): void => {
    component.searchFormData.set({ searchText });
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SeriesCardsGalleryComponent],
      providers: [
        {
          provide: TranslateService,
          useValue: { translate: jest.fn((key: string) => signal(key)) },
        },
      ],
    });

    fixture = TestBed.createComponent(SeriesCardsGalleryComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('series', allSeries);
    fixture.componentRef.setInput('seriesViewMode', SeriesViewMode.INCOMPLETE);
    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('noSeriesMessage', 'no series');
    fixture.componentRef.setInput('noSeriesForFilterTypeMessage', 'no series for filter type');
    fixture.componentRef.setInput('noSeriesForSearchMessage', 'no series for search');
  });

  describe('filteredSeries', () => {
    it('should return all series when no search text is entered', () => {
      expect(filteredNames()).toEqual([
        'Dragon Ball',
        'Dragon Quest',
        'One Piece',
        'Fullmetal Alchemist',
      ]);
    });

    it('should filter by case-insensitive substring of the series name', () => {
      setSearchText('dRaGoN');

      expect(filteredNames()).toEqual(['Dragon Ball', 'Dragon Quest']);
    });

    it('should match substrings anywhere in the series name', () => {
      setSearchText('piece');

      expect(filteredNames()).toEqual(['One Piece']);
    });

    it('should ignore search text shorter than 3 characters', () => {
      setSearchText('dr');

      expect(filteredNames()).toEqual([
        'Dragon Ball',
        'Dragon Quest',
        'One Piece',
        'Fullmetal Alchemist',
      ]);
    });

    it('should trim search text before applying the minimum length requirement', () => {
      setSearchText('  dr  ');

      expect(filteredNames()).toEqual([
        'Dragon Ball',
        'Dragon Quest',
        'One Piece',
        'Fullmetal Alchemist',
      ]);
    });

    it('should filter by media type when search text is empty', () => {
      component.onMediaTypeFilterChange(SeriesMediaTypes.SeriesMediaType.BOOK);

      expect(filteredNames()).toEqual(['Dragon Ball', 'One Piece']);
    });

    it('should combine search text with the media type filter', () => {
      component.onMediaTypeFilterChange(SeriesMediaTypes.SeriesMediaType.BOOK);
      setSearchText('dragon');

      expect(filteredNames()).toEqual(['Dragon Ball']);
    });

    it('should return an empty array when search text and media type filter match nothing', () => {
      component.onMediaTypeFilterChange(SeriesMediaTypes.SeriesMediaType.SHOW);
      setSearchText('dragon');

      expect(filteredNames()).toEqual([]);
    });
  });

  describe('emptyStateMessage', () => {
    const setSeries = (series: readonly SeriesModel[]): void => {
      fixture.componentRef.setInput('series', series);
    };

    it('should fall back to the no-series message when no filter is active', () => {
      setSeries([]);

      expect(component.emptyStateMessage()).toBe('no series');
    });

    it('should return the media type filter message when only a media type is selected', () => {
      setSeries([]);
      component.onMediaTypeFilterChange(SeriesMediaTypes.SeriesMediaType.BOOK);

      expect(component.emptyStateMessage()).toBe('no series for filter type');
    });

    it('should return the search message when at least 3 characters are entered and nothing matches', () => {
      setSearchText('xyz');

      expect(component.emptyStateMessage()).toBe('no series for search');
    });

    it('should prefer the search message over the media type filter message', () => {
      component.onMediaTypeFilterChange(SeriesMediaTypes.SeriesMediaType.SHOW);
      setSearchText('dragon');

      expect(component.emptyStateMessage()).toBe('no series for search');
    });

    it('should ignore search text shorter than 3 characters', () => {
      setSeries([]);
      setSearchText('xy');

      expect(component.emptyStateMessage()).toBe('no series');

      component.onMediaTypeFilterChange(SeriesMediaTypes.SeriesMediaType.BOOK);

      expect(component.emptyStateMessage()).toBe('no series for filter type');
    });

    it('should trim search text before applying the minimum length requirement', () => {
      setSeries([]);
      setSearchText('  xy  ');

      expect(component.emptyStateMessage()).toBe('no series');
    });
  });
});
