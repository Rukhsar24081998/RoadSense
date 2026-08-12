export {
  preprocessSensorSamples,
  classifySpeedContext,
} from "@/lib/sensors/preprocessSensorSamples";
export { detectAnomalies } from "@/lib/sensors/detectAnomalies";
export { clusterSensorEvents } from "@/lib/sensors/clusterSensorEvents";
export { resolveRoutePositions } from "@/lib/sensors/resolveRoutePosition";
export { buildSensorObservations } from "@/lib/sensors/buildSensorObservations";
export { processSensorSamples, replaySensorTrace } from "@/lib/sensors/replaySensorTrace";
export {
  SensorObservationProducer,
  FixtureSensorSource,
  type ObservationProducer,
  type SensorSource,
} from "@/lib/sensors/ObservationProducer";
export {
  buildSyntheticTraceAlongRoute,
  gravityForOrientation,
  SENSOR_TRACE_DISCLOSURE,
} from "@/lib/sensors/buildSyntheticTrace";
export { parseSensorTraceFixture } from "@/lib/sensors/parseSensorTraceFixture";
