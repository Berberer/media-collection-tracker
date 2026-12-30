import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField, required, validate } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { CreateSeriesModel } from '../../../../features/series/model/create.series.model';
import { CreateSeriesVolumeModel } from '../../../../features/series/model/create.series-volume.model';
import { SeriesMediaTypes } from '../../../../features/series/model/media-type.model';
import { UpdateSeriesModel } from '../../../../features/series/model/update.series.model';
import { SeriesTagModel } from '../../../../features/tags/model/series-tag.model';
import { VolumeTagModel } from '../../../../features/tags/model/volume-tag.model';
import { ModalForm } from '../../../services/modal/modal.types';
import { DropdownControlComponent } from '../../core/dropdown-control/dropdown-control.component';
import { MediaTypeBadgeComponent } from '../../core/media-type-badge/media-type-badge.component';
import { TagAssignmentFormControlComponent } from '../../tags/tag-assignment-form-control/tag-assignment-form-control.component';

interface SeriesFormData {
  name: string;
  singleVolume: boolean;
  completed: boolean;
  mediaType: SeriesMediaTypes.SeriesMediaType;
  seriesTags: SeriesTagModel[];
  volumeShoppingLink: string;
  volumeReleaseDate: Date | null;
  volumeInDelivery: boolean;
  volumePurchaseDate: Date | null;
  volumeTags: VolumeTagModel[];
}

/** Inputs accepted by the series form when opened as a modal dialog. */
export interface SeriesFormInputs {
  readonly series: CreateSeriesModel | UpdateSeriesModel;
  readonly allSeriesTags: readonly SeriesTagModel[];
  readonly allVolumeTags: readonly VolumeTagModel[];
}

@Component({
  selector: 'app-series-form',
  templateUrl: './series-form.component.html',
  styleUrl: './series-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    TranslatePipe,
    FormsModule,
    MediaTypeBadgeComponent,
    TagAssignmentFormControlComponent,
    DropdownControlComponent,
    NgClass,
  ],
})
export class SeriesFormComponent extends ModalForm<
  SeriesFormInputs,
  CreateSeriesModel | UpdateSeriesModel
> {
  readonly series = model.required<CreateSeriesModel | UpdateSeriesModel>();
  readonly allSeriesTags = model.required<readonly SeriesTagModel[]>();
  readonly allVolumeTags = model.required<readonly VolumeTagModel[]>();

  readonly saved = output<CreateSeriesModel | UpdateSeriesModel>();

  readonly isCreationMode = signal(false);

  readonly seriesFormData = signal<SeriesFormData>({
    name: '',
    singleVolume: false,
    completed: false,
    mediaType: SeriesMediaTypes.SeriesMediaType.BOOK,
    seriesTags: [],
    volumeShoppingLink: '',
    volumeReleaseDate: null,
    volumeInDelivery: false,
    volumePurchaseDate: null,
    volumeTags: [],
  });
  readonly seriesForm = form(this.seriesFormData, (schemaPath) => {
    required(schemaPath.name);
    required(schemaPath.mediaType);

    // Volume fields validation (only for creation mode with singleVolume)
    required(schemaPath.volumePurchaseDate, {
      when: (context) =>
        this.showVolumeFields() &&
        (context.valueOf(schemaPath.completed) || context.valueOf(schemaPath.volumeInDelivery)),
    });
    validate(
      schemaPath.volumeShoppingLink,
      ({ value }) => !this.showVolumeFields || SeriesFormComponent.validateShoppingLinkUrl(value),
    );
  });

  readonly showVolumeFields = computed(
    () => this.isCreationMode() && this.seriesFormData().singleVolume,
  );

  readonly mediaTypeValues = [
    SeriesMediaTypes.SeriesMediaType.BOOK,
    SeriesMediaTypes.SeriesMediaType.GAME,
    SeriesMediaTypes.SeriesMediaType.MOVIE,
    SeriesMediaTypes.SeriesMediaType.SHOW,
  ];

  constructor() {
    super();

    effect(() => {
      const s = this.series();
      this.seriesFormData.set({
        ...s,
        seriesTags: s.seriesTags?.map((t) => t.clone()) ?? [],
        volumeShoppingLink: '',
        volumeReleaseDate: null,
        volumeInDelivery: false,
        volumePurchaseDate: null,
        volumeTags: [],
      });
      this.isCreationMode.set(s instanceof CreateSeriesModel);
    });
  }

  setInputs(inputs: SeriesFormInputs): void {
    this.series.set(inputs.series);
    this.allSeriesTags.set(inputs.allSeriesTags);
    this.allVolumeTags.set(inputs.allVolumeTags);
  }

  onSave(): void {
    if (this.seriesForm().valid()) {
      const s = this.series();
      const formData = this.seriesFormData();

      if (s instanceof UpdateSeriesModel) {
        this.saved.emit(
          new UpdateSeriesModel({
            id: s.id,
            name: formData.name,
            singleVolume: formData.singleVolume,
            completed: formData.completed,
            mediaType: formData.mediaType,
            seriesTags: formData.seriesTags,
          }),
        );
      } else {
        // For creation mode, include volume data if singleVolume is true
        let volumeModel: CreateSeriesVolumeModel | null = null;

        if (formData.singleVolume) {
          volumeModel = new CreateSeriesVolumeModel({
            sequenceNumber: 1,
            shoppingLink: formData.volumeShoppingLink.trim() ?? null,
            releaseDate: formData.volumeReleaseDate,
            inDelivery: formData.volumeInDelivery,
            purchaseDate: formData.volumePurchaseDate,
            volumeTags: formData.volumeTags,
          });
        }

        const createModel = new CreateSeriesModel({
          name: formData.name,
          singleVolume: formData.singleVolume,
          completed: formData.completed,
          mediaType: formData.mediaType,
          seriesTags: formData.seriesTags,
          volumeModel,
        });

        this.saved.emit(new CreateSeriesModel(createModel));
      }
    }
  }

  private static validateShoppingLinkUrl(value: () => string | null): { kind: string } | null {
    const shoppingLinkInput = value()?.trim();

    if (!shoppingLinkInput) {
      return null;
    }

    return /^(https?:\/\/)?([a-zA-Z0-9]([a-zA-Z0-9-].*[a-zA-Z0-9])?\.)+[a-zA-Z].*$/.test(
      shoppingLinkInput,
    )
      ? null
      : { kind: 'invalidUrl' };
  }
}
