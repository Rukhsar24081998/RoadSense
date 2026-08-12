/**
 * Phase 8 — sensor trace / event types for passive observation detection.
 * Replay-first; live capture sources can feed the same SensorSample[] later.
 */

export type SpeedContext = "known" | "unknown" | "low" | "normal" | "high";

/**
 * One IMU+GPS sample. `t` is seconds from trace start (deterministic; not wall clock).
 */
export type SensorSample = {
  /** Seconds from trace start. */
  t: number;
  lat: number;
  lon: number;
  /** Ground speed in m/s when known; omit/null when unknown. */
  speedMps?: number | null;
  ax: number;
  ay: number;
  az: number;
  /** Horizontal GPS accuracy in meters, when known. */
  accuracyM?: number | null;
};

export type SensorTrace = {
  id: string;
  version: string;
  isPrototype: true;
  disclosure: string;
  /** Fixed ISO epoch for deriving observedAt = baseTimeIso + t (deterministic). */
  baseTimeIso: string;
  sampleHz?: number;
  routeHint?: {
    label: string;
    optionalRouteId?: string | null;
  };
  samples: SensorSample[];
};

export type PreprocessedSensorSample = {
  t: number;
  lat: number;
  lon: number;
  speedMps: number | null;
  speedContext: SpeedContext;
  accuracyM: number | null;
  magnitude: number;
  gravityEstimate: number;
  dynamicAcceleration: number;
  /** RMS of dynamic acceleration in the trailing window ending at this sample. */
  windowRms: number;
  /** Peak dynamic acceleration in the trailing window. */
  windowPeak: number;
};

export type SensorAnomalyKind = "rough_surface" | "vibration_anomaly";

/**
 * Internal detector hit before clustering (not a RoadQualityObservation).
 */
export type SensorCandidateHit = {
  t: number;
  lat: number;
  lon: number;
  kind: SensorAnomalyKind;
  peak: number;
  rms: number;
  speedContext: SpeedContext;
  accuracyM: number | null;
};

/**
 * Clustered roughness / anomaly event before observation mapping.
 */
export type RoughnessEvent = {
  id: string;
  kind: SensorAnomalyKind;
  tStart: number;
  tEnd: number;
  lat: number;
  lon: number;
  peak: number;
  rms: number;
  hitCount: number;
  speedContext: SpeedContext;
  accuracyM: number | null;
  associated: boolean;
  routeMeters: number | null;
  fromMeters: number | null;
  toMeters: number | null;
  snapDistanceMeters: number | null;
};

export const SENSOR_DETECTION_VERSION = "sensor-detect-0.1.0-prototype";

export const DEFAULT_SENSOR_PIPELINE_OPTIONS = {
  /** Gravity EMA alpha (sample-based; ~slow at 10–50 Hz). */
  gravityEmaAlpha: 0.05,
  /** Trailing window length for RMS/peak (seconds). */
  windowSeconds: 0.75,
  /** Peak dynamic-acceleration threshold for vibration_anomaly (m/s²). */
  impactPeakThreshold: 3.5,
  /** RMS threshold for rough_surface (m/s²). */
  roughRmsThreshold: 1.2,
  /** Minimum sustained rough duration (seconds). */
  roughMinDurationSeconds: 1.0,
  /** Speeds below this (m/s) suppress impact detections (~8 km/h). */
  lowSpeedMps: 8 / 3.6,
  /** Speeds above this (m/s) use slightly higher peak threshold (~120 km/h). */
  highSpeedMps: 120 / 3.6,
  /** Extra peak threshold at high speed (m/s²). */
  highSpeedPeakBoost: 0.5,
  /** Max distance from route polyline to associate (meters). */
  maxSnapMeters: 50,
  /** Half-width of observation meter corridor (meters). */
  meterHalfWidth: 40,
  /** Widen half-width when GPS accuracy worse than this (meters). */
  poorAccuracyMeters: 40,
  /** Extra half-width when GPS accuracy is poor (meters). */
  poorAccuracyHalfWidthExtra: 20,
  /** Temporal cluster window (seconds). */
  clusterMaxDeltaSeconds: 1.75,
  /** Spatial cluster radius (meters). */
  clusterMaxDistanceMeters: 20,
  /** Cooldown distance after an emitted cluster (meters). */
  cooldownMeters: 40,
  /** Cooldown time after an emitted cluster (seconds). */
  cooldownSeconds: 4,
  /** New cluster must exceed previous peak by this factor to bypass cooldown. */
  cooldownPeakFactor: 1.5,
  /** Hard cap on sensor observation trust. */
  maxTrust: 0.45,
  /** Cap when speed is unknown. */
  unknownSpeedTrustCap: 0.3,
} as const;

export type SensorPipelineOptions = {
  gravityEmaAlpha: number;
  windowSeconds: number;
  impactPeakThreshold: number;
  roughRmsThreshold: number;
  roughMinDurationSeconds: number;
  lowSpeedMps: number;
  highSpeedMps: number;
  highSpeedPeakBoost: number;
  maxSnapMeters: number;
  meterHalfWidth: number;
  poorAccuracyMeters: number;
  poorAccuracyHalfWidthExtra: number;
  clusterMaxDeltaSeconds: number;
  clusterMaxDistanceMeters: number;
  cooldownMeters: number;
  cooldownSeconds: number;
  cooldownPeakFactor: number;
  maxTrust: number;
  unknownSpeedTrustCap: number;
};
