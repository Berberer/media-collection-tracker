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
  selector: 'app-missing-volumes-page',
  templateUrl: './missing-volumes.page.html',
  styleUrl: './missing-volumes.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, VolumesTableComponent],
})
export class MissingVolumesPage implements OnInit, OnDestroy {
  private readonly title = inject(TitleService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private readonly ngUnsubscribe = new Subject<void>();

  private volumeHandle: ModalHandle<CreateVolumeModel | UpdateVolumeModel> | null = null;
  private purchaseHandle: ModalHandle<PurchaseMethodResult> | null = null;
  private deleteVolumeHandle: ConfirmationHandle | null = null;

  readonly volumeTags$ = this.store.select(TagsStateSelectors.volumeTags);
  readonly missingVolumes$ = this.store.select(VolumesStateSelectors.missingVolumes);

  readonly loadingVolumeTags = signal(false);
  readonly loadingMissingVolumes = signal(false);

  readonly SortableColumn = SortableColumn;
  readonly SortDirection = SortDirection;

  readonly volumeViewMode = VolumeViewMode.NOT_PURCHASED;

  constructor() {
    this.title.setTitleByTranslation('titles.volumes.missing');
  }

  ngOnInit(): void {
    this.setUpGetVolumeTagsActionHandlers();
    this.setUpGetMissingVolumesActionHandlers();
    this.setUpDeleteVolumeActionHandlers();
    this.setUpUpdateVolumeActionHandlers();

    this.store.dispatch([VolumeTags.GetAll, Volumes.GetMissing]);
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

  private setUpGetMissingVolumesActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(Volumes.GetMissing), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingMissingVolumes.set(true));

    this.actions$
      .pipe(ofActionCompleted(Volumes.GetMissing), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingMissingVolumes.set(false));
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
      });

    this.actions$
      .pipe(ofActionSuccessful(Volumes.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.volumeHandle?.succeed();
        this.volumeHandle = null;
        this.purchaseHandle?.succeed();
        this.purchaseHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(Volumes.Update), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => {
        this.volumeHandle?.fail(result.error);
        this.purchaseHandle?.fail(result.error);
      });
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
      prompt: String(this.translate.instant('pages.volumes.missing.delete-volume-prompt')),
    });
    this.deleteVolumeHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new Volumes.Delete(volume.id));
      }
    });
  }

  onMarkVolumeAsPurchased(volume: VolumeModel): void {
    const handle = this.modals.open(PurchaseMethodDialogComponent, {
      releaseDate: volume.releaseDate,
    });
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
