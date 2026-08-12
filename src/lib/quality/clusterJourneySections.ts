import type { JourneyQualitySection } from "@/types/journeyQuality";
import type { RoadQualityBand, RoadSegment, RouteQualityAnalysis } from "@/types/roadQuality";

type SegmentWithAssessment = {
  segment: RoadSegment;
  band: RoadQualityBand;
  score: number | null;
  confidence: number;
};

/**
 * Aggregate contiguous same-band computational segments into JourneyQualitySections.
 * Never merges across known ↔ unknown boundaries (band change includes unknown).
 */
export function clusterJourneySections(analysis: RouteQualityAnalysis): JourneyQualitySection[] {
  const assessmentById = new Map(
    analysis.assessments.map((assessment) => [assessment.segmentId, assessment]),
  );

  const ordered = [...analysis.segments].sort((a, b) => a.fromMeters - b.fromMeters);
  if (ordered.length === 0) {
    return [];
  }

  const annotated: SegmentWithAssessment[] = ordered.map((segment) => {
    const assessment = assessmentById.get(segment.id);
    return {
      segment,
      band: assessment?.band ?? "unknown",
      score: assessment?.score ?? null,
      confidence: assessment?.confidence ?? 0,
    };
  });

  const sections: JourneyQualitySection[] = [];
  let run: SegmentWithAssessment[] = [annotated[0]!];

  for (let i = 1; i < annotated.length; i += 1) {
    const current = annotated[i]!;
    const previousBand = run[0]!.band;
    if (current.band === previousBand) {
      run.push(current);
    } else {
      sections.push(buildSection(run, analysis.isPrototype, sections.length));
      run = [current];
    }
  }

  sections.push(buildSection(run, analysis.isPrototype, sections.length));
  return sections;
}

function buildSection(
  run: SegmentWithAssessment[],
  isPrototype: boolean,
  index: number,
): JourneyQualitySection {
  const first = run[0]!;
  const last = run[run.length - 1]!;
  const fromMeters = first.segment.fromMeters;
  const toMeters = last.segment.toMeters;
  const lengthMeters = run.reduce((sum, item) => sum + item.segment.lengthMeters, 0);

  let weightedScore = 0;
  let scoredLength = 0;
  let weightedConfidence = 0;
  let confidenceLength = 0;

  for (const item of run) {
    if (item.score !== null) {
      weightedScore += item.score * item.segment.lengthMeters;
      scoredLength += item.segment.lengthMeters;
      weightedConfidence += item.confidence * item.segment.lengthMeters;
      confidenceLength += item.segment.lengthMeters;
    }
  }

  const score = scoredLength > 0 ? Math.round(weightedScore / scoredLength) : null;
  const confidence = confidenceLength > 0 ? weightedConfidence / confidenceLength : 0;

  return {
    id: `section:${index}:${first.band}:${Math.round(fromMeters)}-${Math.round(toMeters)}`,
    band: first.band,
    fromMeters,
    toMeters,
    lengthMeters,
    score,
    segmentIds: run.map((item) => item.segment.id),
    confidence,
    isPrototype,
  };
}

/**
 * Severity for a poor section (approved Phase 6 formula).
 * Prefer longer meaningful poor stretches over isolated slightly-worse cells.
 */
export function poorSectionSeverity(section: JourneyQualitySection): number {
  if (section.band !== "poor" || section.lengthMeters <= 0) {
    return 0;
  }
  const avgScore = section.score ?? 39;
  return (section.lengthMeters * (40 - Math.min(avgScore, 39))) / 40;
}

export function comparePoorSectionsBySeverity(
  a: JourneyQualitySection,
  b: JourneyQualitySection,
): number {
  const severityDiff = poorSectionSeverity(b) - poorSectionSeverity(a);
  if (severityDiff !== 0) {
    return severityDiff;
  }
  const lengthDiff = b.lengthMeters - a.lengthMeters;
  if (lengthDiff !== 0) {
    return lengthDiff;
  }
  return a.fromMeters - b.fromMeters;
}
