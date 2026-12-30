import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroCodeBracketSolid } from '@ng-icons/heroicons/solid';
import {
  Actions,
  ofActionCompleted,
  ofActionDispatched,
  ofActionErrored,
  ofActionSuccessful,
  Store,
} from '@ngxs/store';
import { combineLatest, Subject, take, takeUntil } from 'rxjs';

import { environment } from '../environments/environment';
import { CreateSeriesModel } from './features/series/model/create.series.model';
import { SeriesMediaTypes } from './features/series/model/media-type.model';
import { UpdateSeriesModel } from './features/series/model/update.series.model';
import { Series } from './features/series/state/series.state.actions';
import { SeriesStateSelectors } from './features/series/state/series.state.selectors';
import { SeriesTags, VolumeTags } from './features/tags/state/tags.state.actions';
import { TagsStateSelectors } from './features/tags/state/tags.state.selectors';
import { CreateVolumeModel } from './features/volumes/model/create.volume.model';
import { UpdateVolumeModel } from './features/volumes/model/update.volume.model';
import { Volumes } from './features/volumes/state/volumes.state.actions';
import { ModalHostComponent } from './presentation/components/core/modal-host/modal-host.component';
import { NavBarComponent } from './presentation/components/core/nav-bar/nav-bar.component';
import { NotificationToastComponent } from './presentation/components/core/notification-toast/notification-toast.component';
import { SeriesFormComponent } from './presentation/components/series/series-form/series-form.component';
import { VolumeFormComponent } from './presentation/components/volumes/volume-form/volume-form.component';
import { ModalService } from './presentation/services/modal/modal.service';
import { ModalHandle } from './presentation/services/modal/modal.types';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, NavBarComponent, ModalHostComponent, NotificationToastComponent, NgIcon],
  providers: [provideIcons({ heroCodeBracketSolid })],
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private readonly ngUnsubscribe = new Subject<void>();

  private seriesHandle: ModalHandle<CreateSeriesModel | UpdateSeriesModel> | null = null;
  private volumeHandle: ModalHandle<CreateVolumeModel | UpdateVolumeModel> | null = null;

  get appTitle(): string {
    return environment.appTitle;
  }

  get version(): string {
    return environment.version;
  }

  ngOnInit(): void {
    this.setUpCreateSeriesActionHandlers();
    this.setUpCreateVolumeActionHandlers();
  }

  ngOnDestroy(): void {
    this.ngUnsubscribe.next();
    this.ngUnsubscribe.complete();
  }

  private setUpCreateSeriesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Series.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.seriesHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Series.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.seriesHandle?.succeed();
        this.seriesHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Series.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.seriesHandle?.setLoading(false));
  }

  private setUpCreateVolumeActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.volumeHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(Volumes.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.volumeHandle?.succeed();
        this.volumeHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Volumes.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => this.volumeHandle?.fail(result.error));
  }

  onCreateSeries(): void {
    const handle = this.modals.open(
      SeriesFormComponent,
      () => ({
        series: new CreateSeriesModel({
          name: '',
          singleVolume: false,
          completed: false,
          mediaType: SeriesMediaTypes.SeriesMediaType.BOOK,
          seriesTags: [],
          volumeModel: null,
        }),
        allSeriesTags: this.store.selectSnapshot(TagsStateSelectors.seriesTags),
        allVolumeTags: this.store.selectSnapshot(TagsStateSelectors.volumeTags),
      }),
      { loading: true },
    );
    this.seriesHandle = handle;

    // The form is created once both tag loads complete; the inputs factory then
    // snapshots the freshly loaded data.
    combineLatest([
      this.actions$.pipe(ofActionCompleted(SeriesTags.GetAll), take(1)),
      this.actions$.pipe(ofActionCompleted(VolumeTags.GetAll), take(1)),
    ])
      .pipe(takeUntil(this.ngUnsubscribe))
      .subscribe(() => handle.setLoading(false));

    this.store.dispatch([new SeriesTags.GetAll(true), new VolumeTags.GetAll(true)]);

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved' && event.payload instanceof CreateSeriesModel) {
        this.store.dispatch(new Series.Create(event.payload));
      }
    });
  }

  onCreateVolume(): void {
    const handle = this.modals.open(
      VolumeFormComponent,
      () => ({
        volume: {},
        allSeries: this.store.selectSnapshot(SeriesStateSelectors.incompleteSeries),
        allVolumeTags: this.store.selectSnapshot(TagsStateSelectors.volumeTags),
      }),
      { loading: true },
    );
    this.volumeHandle = handle;

    // The form is created once the tag and incomplete-series loads complete; the
    // inputs factory then snapshots the freshly loaded data.
    combineLatest([
      this.actions$.pipe(ofActionCompleted(VolumeTags.GetAll), take(1)),
      this.actions$.pipe(ofActionCompleted(Series.GetIncomplete), take(1)),
    ])
      .pipe(takeUntil(this.ngUnsubscribe))
      .subscribe(() => handle.setLoading(false));

    this.store.dispatch([new VolumeTags.GetAll(true), new Series.GetIncomplete()]);

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved' && event.payload instanceof CreateVolumeModel) {
        this.store.dispatch(new Volumes.Create(event.payload));
      }
    });
  }
}
