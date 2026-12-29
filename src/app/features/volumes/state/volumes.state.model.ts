import { SeriesModel } from '../../series/model/series.model';
import { VolumeModel } from '../model/volume.model';

export interface VolumesStateModel {
  currentVolumesContext: { seriesId: string | null; volumes: VolumeModel[] };
  missingVolumes: VolumeModel[];
  collectedVolumes: Map<SeriesModel, VolumeModel[]>;
  /** Volumes that are bought but not yet arrived (being delivered or preordered). */
  purchasedVolumes: VolumeModel[];
  releasedVolumes: VolumeModel[];
  upcomingVolumes: VolumeModel[];
}

export const defaultVolumesState: VolumesStateModel = {
  currentVolumesContext: { seriesId: null, volumes: [] },
  missingVolumes: [],
  collectedVolumes: new Map<SeriesModel, VolumeModel[]>(),
  purchasedVolumes: [],
  releasedVolumes: [],
  upcomingVolumes: [],
};
