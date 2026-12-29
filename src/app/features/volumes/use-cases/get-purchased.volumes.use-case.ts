import { inject, Service } from '@angular/core';

import { UseCase } from '../../../core/use-case';
import { VolumeModel } from '../model/volume.model';
import { VolumesRepository } from '../repository/volumes.repository';

/**
 * Fetches the volumes that are purchased, i.e. bought but not yet arrived.
 * A purchased volume is either being delivered (`inDelivery` set) or
 * preordered (purchased, in delivery, and with a future release date).
 * This is distinct from *collected* volumes, which are purchased **and**
 * arrived.
 */
@Service()
export class GetPurchasedVolumesUseCase implements UseCase<void, VolumeModel[]> {
  private readonly repository = inject(VolumesRepository);

  /**
   * Get all purchased series volumes, i.e. volumes that are bought but not
   * yet arrived (being delivered or preordered).
   * @returns A list of {@link VolumeModel}.
   */
  execute(): Promise<VolumeModel[]> {
    return this.repository.getInDeliveryVolumes();
  }
}
