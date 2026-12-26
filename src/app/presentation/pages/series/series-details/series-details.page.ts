import { CommonModule, Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArrowLeftSolid,
  heroCheckSolid,
  heroPencilSolid,
  heroPlusSolid,
  heroTrashSolid,
} from '@ng-icons/heroicons/solid';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  Actions,
  ofActionCompleted,
  ofActionDispatched,
  ofActionErrored,
  ofActionSuccessful,
  Store,
} from '@ngxs/store';
import { combineLatest, map, Subject, takeUntil } from 'rxjs';

import { AppRoutes } from '../../../../app.routes';
import { markAsHandled } from '../../../../core/errors';
import { NavigationHistoryService } from '../../../../core/services/navigation-history.service';
import { TitleService } from '../../../../core/services/title.service';
import { SeriesRecordNotFoundError } from '../../../../features/series/errors';
import { CreateSeriesModel } from '../../../../features/series/model/create.series.model';
import { CreateSeriesVolumeModel } from '../../../../features/series/model/create.series-volume.model';
import { SeriesModel } from '../../../../features/series/model/series.model';
import { UpdateSeriesModel } from '../../../../features/series/model/update.series.model';
import { Series } from '../../../../features/series/state/series.state.actions';
import { SeriesStateSelectors } from '../../../../features/series/state/series.state.selectors';
import { SeriesTagModel } from '../../../../features/tags/model/series-tag.model';
import { VolumeTagModel } from '../../../../features/tags/model/volume-tag.model';
import { SeriesTags, VolumeTags } from '../../../../features/tags/state/tags.state.actions';
import { TagsStateSelectors } from '../../../../features/tags/state/tags.state.selectors';
import { CreateVolumeModel } from '../../../../features/volumes/model/create.volume.model';
import { UpdateVolumeModel } from '../../../../features/volumes/model/update.volume.model';
import { VolumeModel } from '../../../../features/volumes/model/volume.model';
import { Volumes } from '../../../../features/volumes/state/volumes.state.actions';
import { VolumesStateSelectors } from '../../../../features/volumes/state/volumes.state.selectors';
import { MediaTypeBadgeComponent } from '../../../components/core/media-type-badge/media-type-badge.component';
import { SortDirection } from '../../../components/core/sort-button/sort-button.component';
import { SeriesFormComponent } from '../../../components/series/series-form/series-form.component';
import { TagAssignmentComponent } from '../../../components/tags/tag-assignment/tag-assignment.component';
import { VolumeFormComponent } from '../../../components/volumes/volume-form/volume-form.component';
import { SortableColumn } from '../../../components/volumes/volumes-table/services/volumes-table-data.service';
import {
  VolumesTableComponent,
  VolumeViewMode,
} from '../../../components/volumes/volumes-table/volumes-table.component';
import { ModalService } from '../../../services/modal/modal.service';
import { ConfirmationHandle, ModalHandle } from '../../../services/modal/modal.types';

@Component({
  selector: 'app-series-details-page',
  templateUrl: './series-details.page.html',
  styleUrl: './series-details.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    TranslatePipe,
    MediaTypeBadgeComponent,
    NgIcon,
    VolumesTableComponent,
    TagAssignmentComponent,
  ],
  providers: [
    provideIcons({
      heroArrowLeftSolid,
      heroCheckSolid,
      heroPencilSolid,
      heroPlusSolid,
      heroTrashSolid,
    }),
  ],
})
export class SeriesDetailsPage implements OnInit, OnDestroy {
  private readonly title = inject(TitleService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly navHistory = inject(NavigationHistoryService);
  private readonly translate = inject(TranslateService);

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private readonly ngUnsubscribe = new Subject<void>();

  private seriesHandle: ModalHandle<CreateSeriesModel | UpdateSeriesModel> | null = null;
  private volumeHandle: ModalHandle<CreateVolumeModel | UpdateVolumeModel> | null = null;
  private markCompletedHandle: ConfirmationHandle | null = null;
  private deleteSeriesHandle: ConfirmationHandle | null = null;
  private deleteVolumeHandle: ConfirmationHandle | null = null;

  readonly series$ = this.store.select(SeriesStateSelectors.currentSeries);
  readonly volumes$ = this.store.select(VolumesStateSelectors.currentVolumes);
  readonly isOrphanedSeries$;

  readonly seriesTags$ = this.store.select(TagsStateSelectors.seriesTags);
  readonly volumeTags$ = this.store.select(TagsStateSelectors.volumeTags);

  readonly showBackButton = computed(() => this.navHistory.hasPrevious());

  readonly loadingSeries = signal(false);
  readonly loadingVolumes = signal(false);
  readonly seriesNotFound = signal(false);

  readonly volumeViewMode = VolumeViewMode.SERIES_DETAILS;
  readonly SortableColumn = SortableColumn;
  readonly SortDirection = SortDirection;

  constructor() {
    this.title.setTitleByTranslation('titles.series.details');

    this.isOrphanedSeries$ = combineLatest([this.series$, this.volumes$]).pipe(
      map(
        ([series, volumes]) =>
          !series?.completed &&
          volumes.every((volume) => volume.purchaseDate !== null && !volume.inDelivery),
      ),
      takeUntil(this.ngUnsubscribe),
    );
  }

  ngOnInit(): void {
    this.setUpGetSeriesByIdActionHandlers();
    this.setUpGetVolumesOfSeriesActionHandlers();
    this.setUpTagLoadActionHandlers();

    this.setUpUpdateSeriesActionHandlers();
    this.setUpUpdateVolumeActionHandlers();
    this.setUpAddVolumeToSeriesActionHandlers();
    this.setUpDeleteSeriesActionHandlers();
    this.setUpDeleteVolumeActionHandlers();

    this.store.dispatch([SeriesTags.GetAll, VolumeTags.GetAll]);

    this.route.params.pipe(takeUntil(this.ngUnsubscribe)).subscribe((params) => {
      if ('id' in params && typeof params['id'] === 'string') {
        const id = params['id'];
        this.store.dispatch([new Series.GetById(id), new Volumes.GetVolumesOfSeries(id)]);
      } else {
        this.loadingSeries.set(false);
        this.seriesNotFound.set(true);
      }
    });
  }

  ngOnDestroy(): void {
    this.ngUnsubscribe.next();
    this.ngUnsubscribe.complete();
  }

  private setUpGetSeriesByIdActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Series.GetById), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingSeries.set(true));

    this.actions$
      .pipe(ofActionCompleted(Series.GetById), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingSeries.set(false));

    this.actions$
      .pipe(ofActionErrored(Series.GetById), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => {
        if (result.error && result.error instanceof SeriesRecordNotFoundError) {
          this.seriesNotFound.set(true);
          markAsHandled(result.error);
        }
      });
  }

  private setUpGetVolumesOfSeriesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.GetVolumesOfSeries), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingVolumes.set(true));

    this.actions$
      .pipe(ofActionCompleted(Volumes.GetVolumesOfSeries), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingVolumes.set(false));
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
      .subscribe(() => {
        this.seriesHandle?.setLoading(true);
        this.markCompletedHandle?.setLoading(true);
      });

    this.actions$
      .pipe(ofActionSuccessful(Series.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.seriesHandle?.succeed();
        this.seriesHandle = null;
        this.markCompletedHandle?.succeed();
        this.markCompletedHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Series.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => {
        this.seriesHandle?.fail(result.error);
        this.markCompletedHandle?.fail(result.error);
      });
  }

  private setUpUpdateVolumeActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.volumeHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Volumes.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.volumeHandle?.succeed();
        this.volumeHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Volumes.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => this.volumeHandle?.fail(result.error));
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
      .subscribe(() => this.deleteSeriesHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Series.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.deleteSeriesHandle?.succeed();
        this.deleteSeriesHandle = null;
        void this.router.navigate([AppRoutes.Series]);
      });

    this.actions$
      .pipe(ofActionErrored(Series.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteSeriesHandle?.setLoading(false));
  }

  private setUpDeleteVolumeActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteVolumeHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Volumes.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.deleteVolumeHandle?.succeed();
        this.deleteVolumeHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Volumes.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteVolumeHandle?.setLoading(false));
  }

  onNavigateBack(): void {
    if (this.navHistory.hasPrevious()) {
      this.location.back();
    }
  }

  onSeriesTagAdded(series: SeriesModel, tag: SeriesTagModel): void {
    this.store.dispatch(new Series.Update({ ...series, seriesTags: [...series.seriesTags, tag] }));
  }

  onSeriesTagRemoved(series: SeriesModel, tag: SeriesTagModel): void {
    this.store.dispatch(
      new Series.Update({
        ...series,
        seriesTags: series.seriesTags.filter((t) => t.id !== tag.id),
      }),
    );
  }

  onVolumeTagAdded({ volume, tag }: { volume: VolumeModel; tag: VolumeTagModel }): void {
    this.store.dispatch(
      new Volumes.Update({
        ...volume,
        volumeTags: [...volume.volumeTags, tag],
      }),
    );
  }

  onVolumeTagRemoved({ volume, tag }: { volume: VolumeModel; tag: VolumeTagModel }): void {
    this.store.dispatch(
      new Volumes.Update({
        ...volume,
        volumeTags: volume.volumeTags.filter((t) => t.id !== tag.id),
      }),
    );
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

  onAddVolume(series: SeriesModel, volumes: VolumeModel[]): void {
    let highestVolumeNumber = null;
    if (volumes.length > 0) {
      highestVolumeNumber = Math.max(...volumes.map((v) => v.sequenceNumber));
    }

    const handle = this.modals.open(
      VolumeFormComponent,
      () => ({
        volume: CreateVolumeModel.createNextSeriesVolume(
          new SeriesModel({ ...series, highestVolumeNumber }),
        ),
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
      if (event.type === 'saved') {
        if (event.payload instanceof CreateVolumeModel) {
          this.store.dispatch(
            new Series.AddVolumeToSeries(
              event.payload.series,
              new CreateSeriesVolumeModel(event.payload),
            ),
          );
        } else if (event.payload instanceof UpdateVolumeModel) {
          this.store.dispatch(new Volumes.Update(event.payload));
        }
      }
    });
  }

  onEditVolume(volume: VolumeModel): void {
    const inputs = {
      volume: new UpdateVolumeModel(volume),
      allSeries: [volume.series],
      allVolumeTags: this.store.selectSnapshot(TagsStateSelectors.volumeTags),
    };

    const handle = this.modals.open(VolumeFormComponent, inputs);
    this.volumeHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        if (event.payload instanceof CreateVolumeModel) {
          this.store.dispatch(
            new Series.AddVolumeToSeries(
              event.payload.series,
              new CreateSeriesVolumeModel(event.payload),
            ),
          );
        } else if (event.payload instanceof UpdateVolumeModel) {
          this.store.dispatch(new Volumes.Update(event.payload));
        }
      }
    });
  }

  onMarkSeriesCompleted(series: SeriesModel): void {
    const handle = this.modals.confirm({
      prompt: String(this.translate.instant('pages.series.details.mark-completed-prompt')),
    });
    this.markCompletedHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(
          new Series.Update(new UpdateSeriesModel({ ...series, completed: true })),
        );
      }
    });
  }

  onDeleteSeries(series: SeriesModel): void {
    const handle = this.modals.confirm({
      prompt: String(this.translate.instant('pages.series.details.delete-series-prompt')),
    });
    this.deleteSeriesHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new Series.Delete(series.id));
      }
    });
  }

  onDeleteVolume(volume: VolumeModel): void {
    const handle = this.modals.confirm({
      prompt: String(this.translate.instant('pages.series.details.delete-volume-prompt')),
    });
    this.deleteVolumeHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new Volumes.Delete(volume.id));
      }
    });
  }
}
