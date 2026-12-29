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
import {
  ChildFieldContext,
  disabled,
  form,
  FormField,
  min,
  required,
  validate,
} from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { SeriesModel } from '../../../../features/series/model/series.model';
import { VolumeTagModel } from '../../../../features/tags/model/volume-tag.model';
import { CreateVolumeModel } from '../../../../features/volumes/model/create.volume.model';
import { UpdateVolumeModel } from '../../../../features/volumes/model/update.volume.model';
import { ModalForm } from '../../../services/modal/modal.types';
import { DropdownControlComponent } from '../../core/dropdown-control/dropdown-control.component';
import { TagAssignmentFormControlComponent } from '../../tags/tag-assignment-form-control/tag-assignment-form-control.component';

interface VolumeFormData {
  series: SeriesModel | null;
  sequenceNumber: number;
  shoppingLink: string;
  releaseDate: Date | null;
  inDelivery: boolean;
  purchaseDate: Date | null;
  volumeTags: VolumeTagModel[];
}

/** Inputs accepted by the volume form when opened as a modal dialog. */
export interface VolumeFormInputs {
  readonly volume: Partial<CreateVolumeModel> | UpdateVolumeModel;
  readonly allSeries: readonly SeriesModel[];
  readonly allVolumeTags: readonly VolumeTagModel[];
}

@Component({
  selector: 'app-volume-form',
  templateUrl: './volume-form.component.html',
  styleUrl: './volume-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormField,
    TranslatePipe,
    FormsModule,
    TagAssignmentFormControlComponent,
    DropdownControlComponent,
    NgClass,
  ],
})
export class VolumeFormComponent extends ModalForm<
  VolumeFormInputs,
  CreateVolumeModel | UpdateVolumeModel
> {
  readonly volume = model.required<Partial<CreateVolumeModel> | UpdateVolumeModel>();
  readonly allSeries = model.required<readonly SeriesModel[]>();
  readonly allVolumeTags = model.required<readonly VolumeTagModel[]>();

  readonly saved = output<CreateVolumeModel | UpdateVolumeModel>();

  setInputs(inputs: VolumeFormInputs): void {
    this.volume.set(inputs.volume);
    this.allSeries.set(inputs.allSeries);
    this.allVolumeTags.set(inputs.allVolumeTags);
  }

  private readonly lastValidVolume = signal<Partial<CreateVolumeModel> | UpdateVolumeModel | null>(
    null,
  );

  readonly volumeFormData = signal<VolumeFormData>({
    series: null,
    sequenceNumber: 1,
    shoppingLink: '',
    releaseDate: null,
    inDelivery: false,
    purchaseDate: null,
    volumeTags: [],
  });

  readonly volumeForm = form(this.volumeFormData, (schemaPath) => {
    required(schemaPath.series);
    required(schemaPath.sequenceNumber);
    required(schemaPath.purchaseDate, {
      when: (context) => context.valueOf(schemaPath.inDelivery),
    });

    min(schemaPath.sequenceNumber, 1);
    validate(schemaPath.shoppingLink, VolumeFormComponent.validateShoppingLinkUrl);

    disabled(schemaPath.series, { when: () => this.lastValidVolume()?.series !== undefined });
    disabled(schemaPath.sequenceNumber, {
      when: (context) =>
        this.lastValidVolume() instanceof UpdateVolumeModel ||
        !!context.valueOf(schemaPath.series)?.singleVolume,
    });
  });

  constructor() {
    super();

    effect(() => {
      const v = this.volume();

      if (v) {
        this.lastValidVolume.set(v);
        this.volumeFormData.set({
          series: v.series?.clone() ?? null,
          sequenceNumber: v?.series?.singleVolume ? 1 : (v?.sequenceNumber ?? 1),
          shoppingLink: v.shoppingLink ?? '',
          releaseDate: v.releaseDate ?? null,
          inDelivery: v.inDelivery ?? false,
          purchaseDate: v.purchaseDate ?? null,
          volumeTags: v.volumeTags?.map((t) => t.clone()) ?? [],
        });
      }
    });
  }

  /**
   * Whether the form's current release date is in the future, in which
   * case the in-delivery checkbox is labeled "Preordered" instead of
   * "In delivery". Independent of the purchase state.
   */
  readonly hasFutureReleaseDate = computed(() => {
    const releaseDate = this.volumeFormData().releaseDate;
    return releaseDate !== null && releaseDate > new Date();
  });

  onSeriesSelected(series: SeriesModel | null): void {
    if (series?.highestVolumeNumber && !series?.singleVolume) {
      this.volumeForm.sequenceNumber().value.set(series.highestVolumeNumber + 1);
    } else {
      this.volumeForm.sequenceNumber().value.set(1);
    }
  }

  onSave(): void {
    if (this.volumeForm().valid()) {
      const volume = this.volume();

      if (volume instanceof UpdateVolumeModel) {
        this.saved.emit(
          new UpdateVolumeModel({
            ...this.volumeFormData(),
            id: volume.id,
            series: this.volumeFormData().series!,
            shoppingLink: this.volumeFormData().shoppingLink.trim() ?? null,
          }),
        );
      } else {
        this.saved.emit(
          new CreateVolumeModel({
            ...this.volumeFormData(),
            series: this.volumeFormData().series!,
            shoppingLink: this.volumeFormData().shoppingLink.trim() ?? null,
          }),
        );
      }
    }
  }

  private static validateShoppingLinkUrl({
    value,
  }: ChildFieldContext<string | null>): { kind: string } | null {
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
