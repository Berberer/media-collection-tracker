import { CommonModule, NgStyle } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  Signal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroMagnifyingGlassSolid } from '@ng-icons/heroicons/solid';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  Actions,
  ofActionCompleted,
  ofActionDispatched,
  ofActionErrored,
  ofActionSuccessful,
  Store,
} from '@ngxs/store';
import { filter, Subject, takeUntil } from 'rxjs';

import { AppRoutes } from '../../../../app.routes';
import { TitleService } from '../../../../core/services/title.service';
import { SeriesModel } from '../../../../features/series/model/series.model';
import { Series } from '../../../../features/series/state/series.state.actions';
import { SeriesStateSelectors } from '../../../../features/series/state/series.state.selectors';
import { VolumeTagModel } from '../../../../features/tags/model/volume-tag.model';
import { VolumeTags } from '../../../../features/tags/state/tags.state.actions';
import { TagsStateSelectors } from '../../../../features/tags/state/tags.state.selectors';
import { CreateVolumeModel } from '../../../../features/volumes/model/create.volume.model';
import { UpdateVolumeModel } from '../../../../features/volumes/model/update.volume.model';
import { VolumeModel } from '../../../../features/volumes/model/volume.model';
import { Volumes } from '../../../../features/volumes/state/volumes.state.actions';
import { VolumesStateSelectors } from '../../../../features/volumes/state/volumes.state.selectors';
import { MediaTypeBadgeComponent } from '../../../components/core/media-type-badge/media-type-badge.component';
import { SortDirection } from '../../../components/core/sort-button/sort-button.component';
import { TagBadgeComponent } from '../../../components/tags/tag-badge/tag-badge.component';
import { VolumeFormComponent } from '../../../components/volumes/volume-form/volume-form.component';
import { SortableColumn } from '../../../components/volumes/volumes-table/services/volumes-table-data.service';
import {
  VolumesTableComponent,
  VolumeViewMode,
} from '../../../components/volumes/volumes-table/volumes-table.component';
import { ModalService } from '../../../services/modal/modal.service';
import { ConfirmationHandle, ModalHandle } from '../../../services/modal/modal.types';

@Component({
  selector: 'app-collected-volumes-page',
  templateUrl: './collected-volumes.page.html',
  styleUrl: './collected-volumes.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    TranslatePipe,
    VolumesTableComponent,
    NgStyle,
    MediaTypeBadgeComponent,
    NgIcon,
    TagBadgeComponent,
  ],
  providers: [provideIcons({ heroMagnifyingGlassSolid })],
})
export class CollectedVolumesPage implements OnInit, OnDestroy {
  private readonly title = inject(TitleService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private readonly ngUnsubscribe = new Subject<void>();

  private volumeHandle: ModalHandle<CreateVolumeModel | UpdateVolumeModel> | null = null;
  private deleteVolumeHandle: ConfirmationHandle | null = null;

  readonly collectedVolumes$ = this.store.select(VolumesStateSelectors.collectedVolumes);
  readonly collectedVolumes = toSignal(this.collectedVolumes$, {
    initialValue: new Map<SeriesModel, VolumeModel[]>(),
  });

  readonly orphanedSeries$ = this.store.select(SeriesStateSelectors.orphanedSeries);
  readonly orphanedSeriesIds: Signal<Set<string>>;

  readonly volumeTags$ = this.store.select(TagsStateSelectors.volumeTags);

  readonly loadingCollectedVolumes = signal(false);
  readonly loadingVolumeTags = signal(false);

  readonly sortedSeries = computed(() => {
    return Array.from(this.collectedVolumes().keys()).sort((a, b) => a.name.localeCompare(b.name));
  });

  readonly SortableColumn = SortableColumn;
  readonly SortDirection = SortDirection;

  readonly volumeViewMode = VolumeViewMode.COLLECTED;

  constructor() {
    this.title.setTitleByTranslation('titles.volumes.collected');

    const orphanedSeries = toSignal(this.orphanedSeries$, {
      initialValue: [] as readonly SeriesModel[],
    });
    this.orphanedSeriesIds = computed(() => new Set(orphanedSeries().map((s) => s.id)));
  }

  ngOnInit(): void {
    this.setUpGetCollectedVolumesActionHandlers();
    this.setUpGetVolumeTagsActionHandlers();
    this.setUpDeleteVolumeActionHandlers();
    this.setUpUpdateVolumeActionHandlers();

    this.store.dispatch([Volumes.GetCollected, VolumeTags.GetAll, Series.GetOrphaned]);
  }

  ngOnDestroy(): void {
    this.ngUnsubscribe.next();
    this.ngUnsubscribe.complete();
  }

  private setUpGetCollectedVolumesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.GetCollected), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingCollectedVolumes.set(true));

    this.actions$
      .pipe(ofActionCompleted(Volumes.GetCollected), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingCollectedVolumes.set(false));
  }

  private setUpGetVolumeTagsActionHandlers(): void {
    this.actions$
      .pipe(
        ofActionDispatched(VolumeTags.GetAll),
        filter(({ globalEvent }) => !globalEvent),
        takeUntil(this.ngUnsubscribe),
      )
      .subscribe(() => this.loadingVolumeTags.set(true));

    this.actions$
      .pipe(ofActionCompleted(VolumeTags.GetAll), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingVolumeTags.set(false));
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

  onDeleteVolume(volume: VolumeModel): void {
    const handle = this.modals.confirm({
      prompt: String(this.translate.instant('pages.volumes.collected.delete-volume-prompt')),
    });
    this.deleteVolumeHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new Volumes.Delete(volume.id));
      }
    });
  }

  onVolumeEdited(volume: VolumeModel): void {
    const inputs = {
      volume: new UpdateVolumeModel(volume),
      allSeries: [volume.series],
      allVolumeTags: this.store.selectSnapshot(TagsStateSelectors.volumeTags),
    };

    const handle = this.modals.open(VolumeFormComponent, inputs);
    this.volumeHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved' && event.payload instanceof UpdateVolumeModel) {
        this.store.dispatch(new Volumes.Update(event.payload));
      }
    });
  }

  async onViewSeriesDetails(series: SeriesModel): Promise<void> {
    await this.router.navigate([AppRoutes.Series, series.id]);
  }
}
