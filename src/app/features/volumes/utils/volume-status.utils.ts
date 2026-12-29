import { VolumeModel } from '../model/volume.model';

export class VolumeStatusUtils {
  /**
   * Determines if a volume should be considered missing.
   * @param volume The volume to check.
   * @returns True if the volume should be considered missing, false otherwise.
   */
  static shouldBeInMissingVolumes(volume: VolumeModel): boolean {
    return !volume.inDelivery && !volume.purchaseDate;
  }

  /**
   * Determines if a volume should be considered collected.
   * @param volume The volume to check.
   * @returns True if the volume should be considered collected, false otherwise.
   */
  static shouldBeInCollectedVolumes(volume: VolumeModel): boolean {
    return volume.purchaseDate !== null && !volume.inDelivery;
  }

  /**
   * Determines if a volume should be considered purchased: bought but not
   * yet arrived, i.e. in delivery (including preorders with a future
   * release date). This is distinct from *collected* volumes, which are
   * purchased and arrived.
   * @param volume The volume to check.
   * @returns True if the volume should be considered purchased, false otherwise.
   */
  static shouldBeInPurchasedVolumes(volume: VolumeModel): boolean {
    return volume.inDelivery;
  }

  /**
   * Determines if a volume is a preorder: purchased, in delivery, and
   * with a release date in the future. A preorder becomes a regular
   * in-delivery volume automatically once its release date has passed.
   * @param volume The volume to check.
   * @returns True if the volume is preordered, false otherwise.
   */
  static isPreordered(volume: VolumeModel): boolean {
    return (
      volume.purchaseDate !== null &&
      volume.inDelivery &&
      volume.releaseDate !== null &&
      volume.releaseDate > new Date()
    );
  }

  /**
   * Determines if a volume should be considered released but missing.
   * @param volume The volume to check.
   * @returns True if the volume should be considered released, false otherwise.
   */
  static shouldBeInReleasedVolumes(volume: VolumeModel): boolean {
    return (
      !volume.inDelivery &&
      !volume.purchaseDate &&
      volume.releaseDate !== null &&
      volume.releaseDate <= new Date()
    );
  }

  /**
   * Determines if a volume should be considered upcoming.
   * @param volume The volume to check.
   * @returns True if the volume should be considered upcoming, false otherwise.
   */
  static shouldBeInUpcomingVolumes(volume: VolumeModel): boolean {
    return (
      !volume.inDelivery &&
      !volume.purchaseDate &&
      (volume.releaseDate === null || volume.releaseDate > new Date())
    );
  }
}
