export type { BBox } from "@/lib/quality/external/bbox";
export { bboxContainsPoint, routeIntersectsBbox } from "@/lib/quality/external/bbox";
export {
  associatePointToRoute,
  associateCorridorToRoute,
  associatePointToCumulative,
  associateCorridorToCumulative,
} from "@/lib/quality/external/associateToRoute";
export type {
  ExternalRoadObservationProvider,
  ExternalObservationsForRouteInput,
} from "@/lib/quality/external/ExternalRoadObservationProvider";
export { associateExternalEvidenceToRoute } from "@/lib/quality/external/ExternalRoadObservationProvider";
export {
  NycExternalRoadObservationProvider,
  createNycExternalRoadObservationProvider,
} from "@/lib/quality/external/nyc/NycExternalRoadObservationProvider";
export {
  NYC_COVERAGE_BBOX,
  NYC_COVERAGE_NOTE,
  NYC_REAL_DATA_DISCLOSURE,
  createNycDatasetFusionConfig,
} from "@/lib/quality/external/nyc/constants";
