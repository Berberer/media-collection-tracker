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
import { SeriesTagModel } from '../../../../features/tags/model/series-tag.model';
import { SeriesTags } from '../../../../features/tags/state/tags.state.actions';
import { TagsStateSelectors } from '../../../../features/tags/state/tags.state.selectors';
import { TagBadgeComponent } from '../../../components/tags/tag-badge/tag-badge.component';
import {
  TagCreationFormComponent,
  TagType,
} from '../../../components/tags/tag-creation-form/tag-creation-form.component';
import { ModalService } from '../../../services/modal/modal.service';
import { ConfirmationHandle, ModalHandle } from '../../../services/modal/modal.types';

@Component({
  selector: 'app-series-tags-page',
  templateUrl: './series-tags.page.html',
  styleUrl: './series-tags.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, TagBadgeComponent],
})
export class SeriesTagsPage implements OnInit, OnDestroy {
  private readonly title = inject(TitleService);
  private readonly translate = inject(TranslateService);

  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly modals = inject(ModalService);

  private readonly ngUnsubscribe = new Subject<void>();

  private tagHandle: ModalHandle<CreateSeriesTagModel | CreateVolumeTagModel> | null = null;
  private deleteHandle: ConfirmationHandle | null = null;

  readonly seriesTags$ = this.store.select(TagsStateSelectors.seriesTags);

  readonly tagType = TagType.SERIES;

  readonly loadingSeriesTags = signal(false);

  constructor() {
    this.title.setTitleByTranslation('titles.tags.series');
  }

  ngOnInit(): void {
    this.setUpGetAllSeriesTagsActionHandlers();
    this.setUpCreateSeriesTagActionHandlers();
    this.setUpDeleteSeriesTagActionHandlers();

    this.store.dispatch(SeriesTags.GetAll);
  }

  ngOnDestroy(): void {
    this.ngUnsubscribe.next();
    this.ngUnsubscribe.complete();
  }

  private setUpGetAllSeriesTagsActionHandlers(): void {
    this.actions$
      .pipe(
        ofActionDispatched(SeriesTags.GetAll),
        filter(({ globalEvent }) => !globalEvent),
        takeUntil(this.ngUnsubscribe),
      )
      .subscribe(() => this.loadingSeriesTags.set(true));

    this.actions$
      .pipe(ofActionCompleted(SeriesTags.GetAll), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.loadingSeriesTags.set(false));
  }

  private setUpCreateSeriesTagActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(SeriesTags.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.tagHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(SeriesTags.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.tagHandle?.succeed();
        this.tagHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(SeriesTags.Create), takeUntil(this.ngUnsubscribe))
      .subscribe(({ result }) => this.tagHandle?.fail(result.error));
  }

  private setUpDeleteSeriesTagActionHandlers(): void {
    this.actions$
      .pipe(ofActionDispatched(SeriesTags.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteHandle?.setLoading(true));

    this.actions$
      .pipe(ofActionSuccessful(SeriesTags.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => {
        this.deleteHandle?.succeed();
        this.deleteHandle = null;
      });

    this.actions$
      .pipe(ofActionErrored(SeriesTags.Delete), takeUntil(this.ngUnsubscribe))
      .subscribe(() => this.deleteHandle?.setLoading(false));
  }

  onCreateSeriesTag(): void {
    const handle = this.modals.open(TagCreationFormComponent, { tagType: this.tagType });
    this.tagHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new SeriesTags.Create(event.payload));
      }
    });
  }

  onDeleteSeriesTag(tag: SeriesTagModel): void {
    const handle = this.modals.confirm({
      prompt: String(this.translate.instant('pages.tags.series.delete-tag-prompt')),
    });
    this.deleteHandle = handle;

    handle.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event.type === 'saved') {
        this.store.dispatch(new SeriesTags.Delete(tag.id));
      }
    });
  }
}
