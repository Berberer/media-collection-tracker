import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  Actions,
  ofActionCompleted,
  ofActionDispatched,
  ofActionErrored,
  ofActionSuccessful,
  Store,
} from '@ngxs/store';
import { Subject, takeUntil } from 'rxjs';

import { AppRoutes } from '../../../../app.routes';
import { TitleService } from '../../../../core/services/title.service';
import { CreateSeriesModel } from '../../../../features/series/model/create.series.model';
import { CreateSeriesVolumeModel } from '../../../../features/series/model/create.series-volume.model';
import { SeriesModel } from '../../../../features/series/model/series.model';
import { UpdateSeriesModel } from '../../../../features/series/model/update.series.model';
import { Series } from '../../../../features/series/state/series.state.actions';
import { SeriesStateSelectors } from '../../../../features/series/state/series.state.selectors';
import { SeriesTags, VolumeTags } from '../../../../features/tags/state/tags.state.actions';
import { TagsStateSelectors } from '../../../../features/tags/state/tags.state.selectors';
import { CreateVolumeModel } from '../../../../features/volumes/model/create.volume.model';
import { UpdateVolumeModel } from '../../../../features/volumes/model/update.volume.model';
import { SeriesViewMode } from '../../../components/series/series-card/series-card.component';
import { SeriesCardsGalleryComponent } from '../../../components/series/series-cards-gallery/series-cards-gallery.component';
import { SeriesFormComponent } from '../../../components/series/series-form/series-form.component';
import { VolumeFormComponent } from '../../../components/volumes/volume-form/volume-form.component';
import { ModalService } from '../../../services/modal/modal.service';
import { ConfirmationHandle, ModalHandle } from '../../../services/modal/modal.types';

@Component({
  selector: 'app-incomplete-series-page',
  templateUrl: './incomplete-series.page.html',
  styleUrl: './incomplete-series.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, SeriesCardsGalleryComponent],
})
export class IncompleteSeriesPage implements OnInit, OnDestroy {
  private readonly title = inject(TitleService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private readonly ngUnsubscribe = new Subject<void>();

  private seriesHandle: ModalHandle<CreateSeriesModel | UpdateSeriesModel> | null = null;
  private volumeHandle: ModalHandle<CreateVolumeModel | UpdateVolumeModel> | null = null;
  private deleteHandle: ConfirmationHandle | null = null;

  readonly incompleteSeries$ = this.store.select(SeriesStateSelectors.incompleteSeries);

  readonly loadingSeries = signal(false);

  readonly seriesViewMode = SeriesViewMode.INCOMPLETE;

  constructor() {
    this.title.setTitleByTranslation('titles.series.incomplete');
  }

  ngOnInit(): void {
    this.setUpGetIncompleteSeriesActionHandlers();
    this.setUpTagLoadActionHandlers();
    this.setUpUpdateSeriesActionHandlers();
    this.setUpAddVolumeToSeriesActionHandlers();
    this.setUpDeleteSeriesActionHandlers();

    this.store.dispatch([SeriesTags.GetAll, VolumeTags.GetAll, new Series.GetIncomplete()]);
  }

  ngOnDestroy(): void {
    this.ngUnsubscribe.next();
    this.ngUnsubscribe.complete();
  }

  private setUpGetIncompleteSeriesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Series.GetIncomplete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingSeries.set(true));

    this.actions$
      .pipe(ofActionCompleted(Series.GetIncomplete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingSeries.set(false));
  }

  private setUpTagLoadActionHandlers(): void {
    this.actions$
      .pipe(ofActionCompleted(SeriesTags.GetAll), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.seriesHandle?.setLoading(false));

    this.actions$
      .pipe(ofActionCompleted(VolumeTags.GetAll), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.volumeHandle?.setLoading(false));
  }

  private setUpUpdateSeriesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Series.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.seriesHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Series.Update), takeUntil(this.ngUnsubscribe))
      .subscribe((update) => {
        this.seriesHandle?.succeed();
        this.seriesHandle = null;

        if (update.updateModel.completed) {
          this.store.dispatch(new Series.GetIncomplete());
        }
      });

    this.actions$
      .pipe(ofActionErrored(Series.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => this.seriesHandle?.fail(result.error));
  }

  private setUpAddVolumeToSeriesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Series.AddVolumeToSeries), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.volumeHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Series.AddVolumeToSeries), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.volumeHandle?.succeed();
        this.volumeHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Series.AddVolumeToSeries), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => this.volumeHandle?.fail(result.error));
  }

  private setUpDeleteSeriesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Series.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Series.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.deleteHandle?.succeed();
        this.deleteHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Series.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteHandle?.setLoading(false));
  }

  onEditSeries(series: SeriesModel): void {
    const handle = this.modals.open(
      SeriesFormComponent,
      () => ({
        series: new UpdateSeriesModel({ ...series }),
        allSeriesTags: this.store.selectSnapshot(TagsStateSelectors.seriesTags),
        allVolumeTags: this.store.selectSnapshot(TagsStateSelectors.volumeTags),
      }),
      { loading: true },
    );
    this.seriesHandle = handle;

    // `ofActionCompleted` clears the loading state, which creates the form with
    // the tag data snapshotted by the inputs factory.
    this.store.dispatch(SeriesTags.GetAll);

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved' && event.payload instanceof UpdateSeriesModel) {
        this.store.dispatch(new Series.Update(event.payload));
      }
    });
  }

  onAddVolume(series: SeriesModel): void {
    const handle = this.modals.open(
      VolumeFormComponent,
      () => ({
        volume: CreateVolumeModel.createNextSeriesVolume(series),
        allSeries: [series],
        allVolumeTags: this.store.selectSnapshot(TagsStateSelectors.volumeTags),
      }),
      { loading: true },
    );
    this.volumeHandle = handle;

    // `ofActionCompleted` clears the loading state, which creates the form with
    // the tag data snapshotted by the inputs factory.
    this.store.dispatch(VolumeTags.GetAll);

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved' && event.payload instanceof CreateVolumeModel) {
        this.store.dispatch(
          new Series.AddVolumeToSeries(
            event.payload.series,
            new CreateSeriesVolumeModel(event.payload),
          ),
        );
      }
    });
  }

  onDeleteSeries(series: SeriesModel): void {
    const handle = this.modals.confirm({
      prompt: String(this.translate.instant('pages.series.incomplete.delete-series-prompt')),
    });
    this.deleteHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new Series.Delete(series.id));
      }
    });
  }

  async onViewSeriesDetails(series: SeriesModel): Promise<void> {
    await this.router.navigate([AppRoutes.Series, series.id]);
  }
}
