import { Selector } from '@ngxs/store';

import { SeriesModel } from '../../series/model/series.model';
import { VolumeModel } from '../model/volume.model';
import { VolumesState } from './volumes.state';
import { VolumesStateModel } from './volumes.state.model';

export abstract class VolumesStateSelectors {
  @Selector([VolumesState])
  static stateModel(stateModel: VolumesStateModel): VolumesStateModel {
    return stateModel;
  }

  @Selector([VolumesState])
  static currentVolumesContext({
    currentVolumesContext,
  }: VolumesStateModel): VolumesStateModel['currentVolumesContext'] {
    return currentVolumesContext;
  }

  @Selector([VolumesState])
  static currentVolumes({ currentVolumesContext }: VolumesStateModel): readonly VolumeModel[] {
    return currentVolumesContext?.volumes ?? [];
  }

  @Selector([VolumesState])
  static missingVolumes({ missingVolumes }: VolumesStateModel): readonly VolumeModel[] {
    return missingVolumes;
  }

  @Selector([VolumesState])
  static collectedVolumes({
    collectedVolumes,
  }: VolumesStateModel): Map<SeriesModel, VolumeModel[]> {
    return collectedVolumes;
  }

  @Selector([VolumesState])
  /**
   * Volumes that are purchased, i.e. bought but not yet arrived
   * (being delivered or preordered).
   */
  static purchasedVolumes({ purchasedVolumes }: VolumesStateModel): readonly VolumeModel[] {
    return purchasedVolumes;
  }

  @Selector([VolumesState])
  static releasedVolumes({ releasedVolumes }: VolumesStateModel): readonly VolumeModel[] {
    return releasedVolumes;
  }

  @Selector([VolumesState])
  static upcomingVolumes({ upcomingVolumes }: VolumesStateModel): readonly VolumeModel[] {
    return upcomingVolumes;
  }
}
