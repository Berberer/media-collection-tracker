import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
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

import { TitleService } from '../../../../core/services/title.service';
import { CreateSeriesTagModel } from '../../../../features/tags/model/create.series-tag.model';
import { CreateVolumeTagModel } from '../../../../features/tags/model/create.volume-tag.model';
import { VolumeTagModel } from '../../../../features/tags/model/volume-tag.model';
import { VolumeTags } from '../../../../features/tags/state/tags.state.actions';
import { TagsStateSelectors } from '../../../../features/tags/state/tags.state.selectors';
import { TagBadgeComponent } from '../../../components/tags/tag-badge/tag-badge.component';
import {
  TagCreationFormComponent,
  TagType,
} from '../../../components/tags/tag-creation-form/tag-creation-form.component';
import { ModalService } from '../../../services/modal/modal.service';
import { ConfirmationHandle, ModalHandle } from '../../../services/modal/modal.types';

@Component({
  selector: 'app-volume-tags-page',
  templateUrl: './volume-tags.page.html',
  styleUrl: './volume-tags.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, TagBadgeComponent],
})
export class VolumeTagsPage implements OnInit, OnDestroy {
  private readonly title = inject(TitleService);
  private readonly translate = inject(TranslateService);

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private readonly ngUnsubscribe = new Subject<void>();

  private tagHandle: ModalHandle<CreateSeriesTagModel | CreateVolumeTagModel> | null = null;
  private deleteHandle: ConfirmationHandle | null = null;

  readonly volumeTags$ = this.store.select(TagsStateSelectors.volumeTags);

  readonly tagType = TagType.VOLUME;

  readonly loadingVolumeTags = signal(false);

  constructor() {
    this.title.setTitleByTranslation('titles.tags.volume');
  }

  ngOnInit(): void {
    this.setUpGetAllVolumeTagsActionHandlers();
    this.setUpCreateVolumeTagActionHandlers();
    this.setUpDeleteVolumeTagActionHandlers();

    this.store.dispatch(VolumeTags.GetAll);
  }

  ngOnDestroy(): void {
    this.ngUnsubscribe.next();
    this.ngUnsubscribe.complete();
  }

  private setUpGetAllVolumeTagsActionHandlers(): void {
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

  private setUpCreateVolumeTagActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(VolumeTags.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.tagHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(VolumeTags.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.tagHandle?.succeed();
        this.tagHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(VolumeTags.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => this.tagHandle?.fail(result.error));
  }

  private setUpDeleteVolumeTagActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(VolumeTags.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(VolumeTags.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.deleteHandle?.succeed();
        this.deleteHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(VolumeTags.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteHandle?.setLoading(false));
  }

  onCreateVolumeTag(): void {
    const handle = this.modals.open(TagCreationFormComponent, { tagType: this.tagType });
    this.tagHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new VolumeTags.Create(event.payload));
      }
    });
  }

  onDeleteVolumeTag(tag: VolumeTagModel): void {
    const handle = this.modals.confirm({
      prompt: String(this.translate.instant('pages.tags.volume.delete-tag-prompt')),
    });
    this.deleteHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new VolumeTags.Delete(tag.id));
      }
    });
  }
}
