import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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
import { filter, Subject, takeUntil } from 'rxjs';

import { AppRoutes } from '../../../../app.routes';
import { TitleService } from '../../../../core/services/title.service';
import { SeriesModel } from '../../../../features/series/model/series.model';
import { VolumeTagModel } from '../../../../features/tags/model/volume-tag.model';
import { VolumeTags } from '../../../../features/tags/state/tags.state.actions';
import { TagsStateSelectors } from '../../../../features/tags/state/tags.state.selectors';
import { CreateVolumeModel } from '../../../../features/volumes/model/create.volume.model';
import { UpdateVolumeModel } from '../../../../features/volumes/model/update.volume.model';
import { VolumeModel } from '../../../../features/volumes/model/volume.model';
import { Volumes } from '../../../../features/volumes/state/volumes.state.actions';
import { VolumesStateSelectors } from '../../../../features/volumes/state/volumes.state.selectors';
import { SortDirection } from '../../../components/core/sort-button/sort-button.component';
import { PurchaseMethodDialogComponent } from '../../../components/volumes/purchase-method-dialog/purchase-method-dialog.component';
import { VolumeFormComponent } from '../../../components/volumes/volume-form/volume-form.component';
import { SortableColumn } from '../../../components/volumes/volumes-table/services/volumes-table-data.service';
import {
  VolumesTableComponent,
  VolumeViewMode,
} from '../../../components/volumes/volumes-table/volumes-table.component';
import { ModalService } from '../../../services/modal/modal.service';
import { ConfirmationHandle, ModalHandle } from '../../../services/modal/modal.types';

interface PurchaseMethodResult {
  readonly purchaseDate: Date;
  readonly inDelivery: boolean;
}

@Component({
  selector: 'app-volumes-tracking-dashboard-page',
  templateUrl: './volumes-tracking-dashboard.page.html',
  styleUrl: './volumes-tracking-dashboard.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, VolumesTableComponent, TranslatePipe],
})
export class VolumesTrackingDashboardPage implements OnInit, OnDestroy {
  private readonly title = inject(TitleService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private volumeHandle: ModalHandle<CreateVolumeModel | UpdateVolumeModel> | null = null;
  private purchaseHandle: ModalHandle<PurchaseMethodResult> | null = null;
  private markDeliveredHandle: ConfirmationHandle | null = null;
  private deleteVolumeHandle: ConfirmationHandle | null = null;

  private readonly ngUnsubscribe = new Subject<void>();

  readonly volumeTags$ = this.store.select(TagsStateSelectors.volumeTags);
  readonly inDeliveryVolumes$ = this.store.select(VolumesStateSelectors.inDeliveryVolumes);
  readonly releasedVolumes$ = this.store.select(VolumesStateSelectors.releasedVolumes);
  readonly upcomingVolumes$ = this.store.select(VolumesStateSelectors.upcomingVolumes);
  readonly upcomingVolumes = toSignal(this.upcomingVolumes$, { initialValue: [] });

  readonly VolumeViewMode = VolumeViewMode;
  readonly SortableColumn = SortableColumn;
  readonly SortDirection = SortDirection;

  readonly loadingVolumeTags = signal(false);
  readonly loadingInDeliveryVolumes = signal(false);
  readonly loadingReleasedVolumes = signal(false);
  readonly loadingUpcomingVolumes = signal(false);

  readonly selectedUpcomingTimeframe = signal<number | null>(30);

  readonly filteredUpcomingVolumes = computed(() => {
    const timeframeDays = this.selectedUpcomingTimeframe();

    if (timeframeDays !== null) {
      const maxReleaseDate = new Date();
      maxReleaseDate.setDate(maxReleaseDate.getDate() + timeframeDays);

      return this.upcomingVolumes().filter(
        (volume) => volume.releaseDate !== null && volume.releaseDate <= maxReleaseDate,
      );
    } else {
      return this.upcomingVolumes();
    }
  });

  constructor() {
    this.title.setTitleByTranslation('titles.volumes.tracking-dashboard');
  }

  ngOnInit(): void {
    this.setUpGetVolumeTagsActionHandlers();
    this.setUpGetInDeliveryVolumesActionHandlers();
    this.setUpGetReleasedVolumesActionHandlers();
    this.setUpGetUpcomingVolumesActionHandlers();
    this.setUpDeleteVolumeActionHandlers();
    this.setUpUpdateVolumeActionHandlers();

    this.store.dispatch([
      VolumeTags.GetAll,
      Volumes.GetInDelivery,
      Volumes.GetReleased,
      Volumes.GetUpcoming,
    ]);
  }

  ngOnDestroy(): void {
    this.ngUnsubscribe.next();
    this.ngUnsubscribe.complete();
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

  private setUpGetInDeliveryVolumesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.GetInDelivery), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingInDeliveryVolumes.set(true));

    this.actions$
      .pipe(ofActionCompleted(Volumes.GetInDelivery), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingInDeliveryVolumes.set(false));
  }

  private setUpGetReleasedVolumesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.GetReleased), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingReleasedVolumes.set(true));

    this.actions$
      .pipe(ofActionCompleted(Volumes.GetReleased), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingReleasedVolumes.set(false));
  }

  private setUpGetUpcomingVolumesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.GetUpcoming), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingUpcomingVolumes.set(true));

    this.actions$
      .pipe(ofActionCompleted(Volumes.GetUpcoming), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingUpcomingVolumes.set(false));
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
      .subscribe(() => {
        this.volumeHandle?.setLoading(true);
        this.purchaseHandle?.setLoading(true);
        this.markDeliveredHandle?.setLoading(true);
      });

    this.actions$
      .pipe(ofActionSuccessful(Volumes.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.volumeHandle?.succeed();
        this.volumeHandle = null;
        this.purchaseHandle?.succeed();
        this.purchaseHandle = null;
        this.markDeliveredHandle?.succeed();
        this.markDeliveredHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Volumes.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => {
        this.volumeHandle?.fail(result.error);
        this.purchaseHandle?.fail(result.error);
        this.markDeliveredHandle?.fail(result.error);
      });
  }

  onVolumeMarkedAsDelivered(volume: VolumeModel): void {
    const handle = this.modals.confirm({
      prompt: String(
        this.translate.instant('pages.volumes.tracking-dashboard.mark-delivered-prompt'),
      ),
    });
    this.markDeliveredHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(
          new Volumes.Update(
            new UpdateVolumeModel({
              ...volume,
              inDelivery: false,
            }),
          ),
        );
      }
    });
  }

  onVolumeMarkedAsBought(volume: VolumeModel): void {
    const handle = this.modals.open(PurchaseMethodDialogComponent, undefined);
    this.purchaseHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(
          new Volumes.Update({
            ...volume,
            purchaseDate: event.payload.purchaseDate,
            inDelivery: event.payload.inDelivery,
          }),
        );
      }
    });
  }

  onUpcomingTimeframeChange(days: number | null): void {
    this.selectedUpcomingTimeframe.set(days);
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

  onDeleteVolume(volume: VolumeModel): void {
    const handle = this.modals.confirm({
      prompt: String(
        this.translate.instant('pages.volumes.tracking-dashboard.delete-volume-prompt'),
      ),
    });
    this.deleteVolumeHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new Volumes.Delete(volume.id));
      }
    });
  }

  async onViewSeriesDetails(series: SeriesModel): Promise<void> {
    await this.router.navigate([AppRoutes.Series, series.id]);
  }
}
