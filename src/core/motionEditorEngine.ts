import type { Exercise } from '../types/gym';
import {
  DEFAULT_ANATOMY_CONFIG,
  DEFAULT_MOTION_OVERRIDES,
  type AnatomyConfig,
  type AnimatableParamKey,
  type CurvePoint,
  type KeyframeAdjustment,
  type MotionOverrideSpec,
  type TempoPhases,
} from '../types/motion';
import {
  solveExercisePose3D,
  type ExercisePose3D,
  type Vec3,
} from './exercisePoseSolver';
import { enforcePoseClearance } from './poseCollisionSolver';

export interface TempoSample {
  /** Normalized biomechanical solver cycle 0..1 */
  solverP: number;
  /** Active phase name */
  phase: 'eccentric' | 'bottom_pause' | 'concentric' | 'top_pause';
  /** Total rep cycle duration in seconds */
  totalDurationSec: number;
  /** Phase boundaries in normalized timeline time [0..1] */
  boundaries: {
    eccEnd: number;
    botEnd: number;
    conEnd: number;
  };
}

export function getTotalTempoDuration(tempo: TempoPhases): number {
  return Math.max(
    0.8,
    tempo.eccentricSec + tempo.bottomPauseSec + tempo.concentricSec + tempo.topPauseSec
  );
}

type SolverCycleKind = 'ecc_first' | 'con_first' | 'alt_ecc_first' | 'alt_con_first' | 'symmetric';

const solverCycleKindCache = new Map<string, SolverCycleKind>();

function getSolverCycleKind(solverExercise: Exercise): SolverCycleKind {
  const key = solverExercise.id;
  const cached = solverCycleKindCache.get(key);
  if (cached !== undefined) return cached;
  const s0 = solveExercisePose3D(solverExercise, 0).telemetry.stretchFactor;
  const s25 = solveExercisePose3D(solverExercise, 0.25).telemetry.stretchFactor;
  const s50 = solveExercisePose3D(solverExercise, 0.5).telemetry.stretchFactor;

  let kind: SolverCycleKind = 'symmetric';
  if (s50 > s0 + 0.15) kind = 'ecc_first';
  else if (s50 < s0 - 0.15) kind = 'con_first';
  else if (s25 > s0 + 0.15) kind = 'alt_ecc_first';
  else if (s25 < s0 - 0.15) kind = 'alt_con_first';

  solverCycleKindCache.set(key, kind);
  return kind;
}

/**
 * Maps linear timeline playback position u in [0, 1) through the 4 biomechanical
 * tempo phases into the Ferro solver parameter p in [0, 1).
 *
 * Automatically respects each solver's stretch direction so Phase 1 (0..eccEnd)
 * ALWAYS performs the slow controlled eccentric and Phase 3 (botEnd..conEnd)
 * ALWAYS performs the fast concentric drive — including single-cycle pulls/curls
 * and double-cycle alternating exercises (e.g. alternating curls & walking lunges).
 */
export function evaluateTempoPhase(
  uRaw: number,
  tempo: TempoPhases,
  cycleKind: SolverCycleKind = 'ecc_first'
): TempoSample {
  const safeU = Number.isFinite(uRaw) ? uRaw : 0;
  const u = ((safeU % 1) + 1) % 1;
  const ecc = Math.max(0.15, Number.isFinite(tempo.eccentricSec) ? tempo.eccentricSec : 0.15);
  const bot = Math.max(0, Number.isFinite(tempo.bottomPauseSec) ? tempo.bottomPauseSec : 0);
  const con = Math.max(0.15, Number.isFinite(tempo.concentricSec) ? tempo.concentricSec : 0.15);
  const top = Math.max(0, Number.isFinite(tempo.topPauseSec) ? tempo.topPauseSec : 0);
  const total = ecc + bot + con + top;

  const eccEnd = ecc / total;
  const botEnd = (ecc + bot) / total;
  const conEnd = (ecc + bot + con) / total;

  if (cycleKind === 'symmetric') {
    return {
      solverP: u,
      phase: u < 0.5 ? 'eccentric' : 'concentric',
      totalDurationSec: total,
      boundaries: { eccEnd: 0.5, botEnd: 0.5, conEnd: 1 },
    };
  }

  // Alternating built-in 2-side solvers (0..0.5 right side, 0.5..1.0 left side):
  // run a continuous monotonic half-cycle (0 -> 0.5 -> 1.0) on each side so u = 0.5
  // and u = 1.0 meet seamlessly at the shared neutral/stretched transition pose.
  if (cycleKind === 'alt_ecc_first' || cycleKind === 'alt_con_first') {
    const isSecondSide = u >= 0.5;
    const subU = isSecondSide ? (u - 0.5) * 2 : u * 2;
    const halfOffset = isSecondSide ? 0.5 : 0;
    const altTotalDuration = total * 1.4;
    let subP = 0;
    let phase: TempoSample['phase'] = 'eccentric';

    if (cycleKind === 'alt_ecc_first') {
      if (subU < eccEnd) {
        subP = (subU / eccEnd) * 0.5;
        phase = 'eccentric';
      } else if (subU < botEnd) {
        subP = 0.5;
        phase = 'bottom_pause';
      } else if (subU < conEnd) {
        subP = 0.5 + ((subU - botEnd) / Math.max(1e-4, conEnd - botEnd)) * 0.5;
        phase = 'concentric';
      } else {
        subP = 1;
        phase = 'top_pause';
      }
    } else {
      const conEndAlt = con / total;
      const topEndAlt = (con + top) / total;
      const eccEndAlt = (con + top + ecc) / total;
      if (subU < conEndAlt) {
        subP = (subU / conEndAlt) * 0.5;
        phase = 'concentric';
      } else if (subU < topEndAlt) {
        subP = 0.5;
        phase = 'top_pause';
      } else if (subU < eccEndAlt) {
        subP = 0.5 + ((subU - topEndAlt) / Math.max(1e-4, eccEndAlt - topEndAlt)) * 0.5;
        phase = 'eccentric';
      } else {
        subP = 1;
        phase = 'bottom_pause';
      }
    }

    const rawSolverP = halfOffset + subP * 0.5;
    return {
      solverP: rawSolverP >= 1 ? 0 : rawSolverP,
      phase,
      totalDurationSec: altTotalDuration,
      boundaries: { eccEnd, botEnd, conEnd },
    };
  }

  const concentricFirst = cycleKind === 'con_first';

  if (u < eccEnd) {
    const local = u / eccEnd;
    return {
      solverP: concentricFirst ? 0.5 + local * 0.5 : local * 0.5,
      phase: 'eccentric',
      totalDurationSec: total,
      boundaries: { eccEnd, botEnd, conEnd },
    };
  }
  if (u < botEnd) {
    return {
      solverP: concentricFirst ? 0 : 0.5,
      phase: 'bottom_pause',
      totalDurationSec: total,
      boundaries: { eccEnd, botEnd, conEnd },
    };
  }
  if (u < conEnd) {
    const local = (u - botEnd) / Math.max(1e-4, conEnd - botEnd);
    return {
      solverP: concentricFirst ? local * 0.5 : 0.5 + local * 0.5,
      phase: 'concentric',
      totalDurationSec: total,
      boundaries: { eccEnd, botEnd, conEnd },
    };
  }
  return {
    solverP: concentricFirst ? 0.5 : 0,
    phase: 'top_pause',
    totalDurationSec: total,
    boundaries: { eccEnd, botEnd, conEnd },
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function addV(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function subV(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scaleV(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function lenV(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}

function normV(a: Vec3, fallback: Vec3 = { x: 0, y: 1, z: 0 }): Vec3 {
  const l = lenV(a);
  if (l < 1e-6) return { ...fallback };
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

function dotV(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function rotatePointAroundZ(pt: Vec3, pivot: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = pt.x - pivot.x;
  const dy = pt.y - pivot.y;
  return {
    x: pivot.x + dx * c - dy * s,
    y: pivot.y + dx * s + dy * c,
    z: pt.z,
  };
}

/**
 * Exact 2-bone analytical IK solver preserving anatomical segment lengths l1 and l2.
 * Uses `poleHint` to determine the bend plane (elbow/knee direction).
 */
function solveTwoBoneIK(
  root: Vec3,
  target: Vec3,
  l1: number,
  l2: number,
  poleHint: Vec3
): { mid: Vec3; end: Vec3 } {
  const toTarget = subV(target, root);
  const rawDist = lenV(toTarget);
  const minDist = Math.abs(l1 - l2) + 0.025;
  const maxDist = l1 + l2 - 0.004;
  const d = clamp(rawDist, minDist, maxDist);
  const dir = normV(toTarget, { x: 0, y: -1, z: 0 });
  const clampedEnd = addV(root, scaleV(dir, d));

  // Project poleHint orthogonal to dir
  const toPole = subV(poleHint, root);
  const proj = dotV(toPole, dir);
  let bendDir = subV(toPole, scaleV(dir, proj));
  if (lenV(bendDir) < 1e-5) {
    bendDir = { x: -dir.y, y: dir.x, z: 0 };
    if (lenV(bendDir) < 1e-5) bendDir = { x: 0, y: 0, z: 1 };
  }
  bendDir = normV(bendDir);

  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const along = l1 * cosA;
  const perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));

  const mid = addV(addV(root, scaleV(dir, along)), scaleV(bendDir, perp));
  return { mid, end: clampedEnd };
}

function cloneVec(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function clonePose(pose: ExercisePose3D): ExercisePose3D {
  return JSON.parse(JSON.stringify(pose)) as ExercisePose3D;
}

/**
 * Mirrors all X coordinates of a supine flat bench pose so head points toward -X
 * and feet toward +X, matching Ferro's canonical incline bench orientation.
 */
function mirrorPoseX(pose: ExercisePose3D): void {
  const flip = (p: Vec3) => {
    p.x = -p.x;
  };
  flip(pose.pelvisCenter);
  flip(pose.neckBase);
  flip(pose.head);
  flip(pose.shoulders.left);
  flip(pose.shoulders.right);
  flip(pose.elbows.left);
  flip(pose.elbows.right);
  flip(pose.wrists.left);
  flip(pose.wrists.right);
  flip(pose.hips.left);
  flip(pose.hips.right);
  flip(pose.knees.left);
  flip(pose.knees.right);
  flip(pose.ankles.left);
  flip(pose.ankles.right);
  flip(pose.footHeels.left);
  flip(pose.footHeels.right);
  flip(pose.footToes.left);
  flip(pose.footToes.right);
  pose.palmDir.x = -pose.palmDir.x;
  if (pose.apparatus.barbell) flip(pose.apparatus.barbell.center);
  if (pose.apparatus.dumbbells) {
    if (Math.abs(pose.apparatus.dumbbells.left.x) < 20) flip(pose.apparatus.dumbbells.left);
    if (Math.abs(pose.apparatus.dumbbells.right.x) < 20) flip(pose.apparatus.dumbbells.right);
  }
  if (pose.apparatus.bench) {
    flip(pose.apparatus.bench.seatPos);
    if (pose.apparatus.bench.backCenterOverride) flip(pose.apparatus.bench.backCenterOverride);
  }
  if (pose.apparatus.resistanceBand) {
    for (const seg of pose.apparatus.resistanceBand.segments) {
      flip(seg.from);
      flip(seg.to);
    }
    if (pose.apparatus.resistanceBand.anchorMarker) {
      flip(pose.apparatus.resistanceBand.anchorMarker);
    }
  }
  if (pose.apparatus.machine?.kind === 'bench_rack' || pose.apparatus.machine?.kind === 'squat_rack') {
    pose.apparatus.machine.rackX = -pose.apparatus.machine.rackX;
  } else if (pose.apparatus.machine?.kind === 'smith_machine') {
    pose.apparatus.machine.barX = -pose.apparatus.machine.barX;
  }
  pose.cameraTarget.x = -pose.cameraTarget.x;
}

/**
 * Evaluates smooth cyclic cosine interpolation over user-edited keyframe offsets.
 */
function sampleKeyframeOffsets(
  uRaw: number,
  keyframes: KeyframeAdjustment[]
): {
  pelvisYOffset: number;
  torsoLeanDeg: number;
  handOffsetX: number;
  handOffsetY: number;
  gripWidthDelta: number;
  elbowFlareDeg: number;
  kneeFlexDelta: number;
  lumbarArchDelta: number;
  sternumClosureDelta: number;
} {
  const zero = {
    pelvisYOffset: 0,
    torsoLeanDeg: 0,
    handOffsetX: 0,
    handOffsetY: 0,
    gripWidthDelta: 0,
    elbowFlareDeg: 0,
    kneeFlexDelta: 0,
    lumbarArchDelta: 0,
    sternumClosureDelta: 0,
  };
  if (!keyframes || keyframes.length === 0) return zero;
  if (keyframes.length === 1) {
    const k = keyframes[0];
    return {
      pelvisYOffset: k.pelvisYOffset,
      torsoLeanDeg: k.torsoLeanDeg,
      handOffsetX: k.handOffsetX,
      handOffsetY: k.handOffsetY,
      gripWidthDelta: k.gripWidthDelta,
      elbowFlareDeg: k.elbowFlareDeg,
      kneeFlexDelta: k.kneeFlexDelta,
      lumbarArchDelta: k.lumbarArchDelta ?? 0,
      sternumClosureDelta: k.sternumClosureDelta ?? 0,
    };
  }

  const u = ((uRaw % 1) + 1) % 1;
  const sorted = [...keyframes].sort((a, b) => a.p - b.p);

  let k0 = sorted[sorted.length - 1];
  let k1 = sorted[0];
  let p0 = k0.p - 1;
  let p1 = k1.p;

  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].p <= u) {
      k0 = sorted[i];
      p0 = k0.p;
      const next = sorted[(i + 1) % sorted.length];
      k1 = next;
      p1 = i + 1 < sorted.length ? next.p : next.p + 1;
    }
  }

  const span = Math.max(1e-4, p1 - p0);
  const rawT = clamp((u - p0) / span, 0, 1);
  const t = 0.5 - 0.5 * Math.cos(rawT * Math.PI);

  return {
    pelvisYOffset: lerp(k0.pelvisYOffset, k1.pelvisYOffset, t),
    torsoLeanDeg: lerp(k0.torsoLeanDeg, k1.torsoLeanDeg, t),
    handOffsetX: lerp(k0.handOffsetX, k1.handOffsetX, t),
    handOffsetY: lerp(k0.handOffsetY, k1.handOffsetY, t),
    gripWidthDelta: lerp(k0.gripWidthDelta, k1.gripWidthDelta, t),
    elbowFlareDeg: lerp(k0.elbowFlareDeg, k1.elbowFlareDeg, t),
    kneeFlexDelta: lerp(k0.kneeFlexDelta, k1.kneeFlexDelta, t),
    lumbarArchDelta: lerp(k0.lumbarArchDelta ?? 0, k1.lumbarArchDelta ?? 0, t),
    sternumClosureDelta: lerp(k0.sternumClosureDelta ?? 0, k1.sternumClosureDelta ?? 0, t),
  };
}

function mapProgressWithRom(
  solverP: number,
  overrides: MotionOverrideSpec,
  solverId?: string
): number {
  // Walking lunges use an asymmetric 2-stride loop (0..0.5 right stride, 0.5..1 left stride)
  if (solverId === 'ex_affondi_camminati_man' || solverId === 'ex_affondi_camminati_bil') {
    return solverP;
  }
  const excursion01 = solverP <= 0.5 ? solverP * 2 : (1 - solverP) * 2;
  const start = clamp(overrides.startProgress, 0, 0.45);
  const end = clamp(overrides.endProgress, Math.max(start + 0.1, 0.55), 1.0);
  const scaledExcursion = clamp(start + (end - start) * excursion01 * overrides.romScale, 0, 1);
  return solverP <= 0.5 ? scaledExcursion * 0.5 : 1 - scaledExcursion * 0.5;
}

/**
 * Evaluates a multi-point parameter curve (start / mid / peak / end / custom points)
 * using smooth C1 cosine interpolation so cyclic animations stay jerk-free.
 */
export function evaluateParameterCurve(
  points: CurvePoint[] | undefined,
  fallbackValue: number,
  uRaw: number
): number {
  const safeFallback = Number.isFinite(fallbackValue) ? fallbackValue : 0;
  if (!points || points.length === 0) return safeFallback;
  const validPoints = points.filter((pt) => Number.isFinite(pt.p) && Number.isFinite(pt.value));
  if (validPoints.length === 0) return safeFallback;
  if (validPoints.length === 1) return validPoints[0].value;

  const u = clamp(Number.isFinite(uRaw) ? uRaw : 0, 0, 1);
  const sorted = [...validPoints].sort((a, b) => a.p - b.p);

  if (u <= sorted[0].p) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (u >= last.p) return last.value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (u >= a.p && u <= b.p) {
      const span = Math.max(1e-4, b.p - a.p);
      const rawT = clamp((u - a.p) / span, 0, 1);
      const t = 0.5 - 0.5 * Math.cos(rawT * Math.PI);
      return lerp(a.value, b.value, t);
    }
  }
  return last.value;
}

export function hasActiveParameterCurves(
  curves?: Partial<Record<AnimatableParamKey, CurvePoint[]>>
): boolean {
  if (!curves) return false;
  for (const pts of Object.values(curves)) {
    if (Array.isArray(pts) && pts.some((pt) => Math.abs(pt.value) > 1e-4)) {
      return true;
    }
  }
  return false;
}

function areCurvesEqual(
  a?: Partial<Record<AnimatableParamKey, CurvePoint[]>>,
  b?: Partial<Record<AnimatableParamKey, CurvePoint[]>>
): boolean {
  const keysA = Object.keys(a ?? {}).filter(
    (k) => (a?.[k as AnimatableParamKey]?.length ?? 0) >= 2
  );
  const keysB = Object.keys(b ?? {}).filter(
    (k) => (b?.[k as AnimatableParamKey]?.length ?? 0) >= 2
  );
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const ptsA = a?.[k as AnimatableParamKey] ?? [];
    const ptsB = b?.[k as AnimatableParamKey] ?? [];
    if (ptsA.length !== ptsB.length) return false;
    for (let i = 0; i < ptsA.length; i++) {
      if (
        Math.abs(ptsA[i].p - ptsB[i].p) > 1e-3 ||
        Math.abs(ptsA[i].value - ptsB[i].value) > 1e-4
      ) {
        return false;
      }
    }
  }
  return true;
}

function areKeyframesEqual(a: KeyframeAdjustment[], b: KeyframeAdjustment[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ka = a[i];
    const kb = b[i];
    if (
      Math.abs(ka.p - kb.p) > 1e-3 ||
      ka.label !== kb.label ||
      Math.abs(ka.pelvisYOffset - kb.pelvisYOffset) > 1e-4 ||
      Math.abs(ka.torsoLeanDeg - kb.torsoLeanDeg) > 1e-4 ||
      Math.abs(ka.handOffsetX - kb.handOffsetX) > 1e-4 ||
      Math.abs(ka.handOffsetY - kb.handOffsetY) > 1e-4 ||
      Math.abs(ka.gripWidthDelta - kb.gripWidthDelta) > 1e-4 ||
      Math.abs(ka.elbowFlareDeg - kb.elbowFlareDeg) > 1e-4 ||
      Math.abs(ka.kneeFlexDelta - kb.kneeFlexDelta) > 1e-4 ||
      Math.abs((ka.lumbarArchDelta ?? 0) - (kb.lumbarArchDelta ?? 0)) > 1e-4 ||
      Math.abs((ka.sternumClosureDelta ?? 0) - (kb.sternumClosureDelta ?? 0)) > 1e-4
    ) {
      return false;
    }
  }
  return true;
}

export function isOverrideModified(
  overrides: MotionOverrideSpec,
  baseline: MotionOverrideSpec = DEFAULT_MOTION_OVERRIDES
): boolean {
  const d = baseline;
  return (
    Math.abs(overrides.startProgress - d.startProgress) > 1e-4 ||
    Math.abs(overrides.endProgress - d.endProgress) > 1e-4 ||
    Math.abs(overrides.romScale - d.romScale) > 1e-4 ||
    Math.abs(overrides.torsoLeanOffsetDeg - d.torsoLeanOffsetDeg) > 1e-4 ||
    Math.abs(overrides.shoulderAngleOffsetDeg - d.shoulderAngleOffsetDeg) > 1e-4 ||
    Math.abs(overrides.elbowFlareOffsetDeg - d.elbowFlareOffsetDeg) > 1e-4 ||
    Math.abs(overrides.hipHingeOffsetDeg - d.hipHingeOffsetDeg) > 1e-4 ||
    Math.abs((overrides.lumbarArchOffsetM ?? 0) - (d.lumbarArchOffsetM ?? 0)) > 1e-4 ||
    Math.abs((overrides.sternumClosureM ?? 0) - (d.sternumClosureM ?? 0)) > 1e-4 ||
    Math.abs(overrides.kneeDepthOffsetM - d.kneeDepthOffsetM) > 1e-4 ||
    Math.abs(overrides.handOffsetX - d.handOffsetX) > 1e-4 ||
    Math.abs(overrides.handOffsetY - d.handOffsetY) > 1e-4 ||
    Math.abs(overrides.gripWidthDeltaM - d.gripWidthDeltaM) > 1e-4 ||
    Math.abs(overrides.footStanceDeltaM - d.footStanceDeltaM) > 1e-4 ||
    Math.abs(overrides.footOffsetX - d.footOffsetX) > 1e-4 ||
    overrides.benchInclineDeg !== d.benchInclineDeg ||
    Math.abs(overrides.cablePulleyYOffset - d.cablePulleyYOffset) > 1e-4 ||
    Math.abs(overrides.cableTowerXOffset - d.cableTowerXOffset) > 1e-4 ||
    overrides.executionMode !== d.executionMode ||
    Math.abs(overrides.tempo.eccentricSec - d.tempo.eccentricSec) > 1e-4 ||
    Math.abs(overrides.tempo.bottomPauseSec - d.tempo.bottomPauseSec) > 1e-4 ||
    Math.abs(overrides.tempo.concentricSec - d.tempo.concentricSec) > 1e-4 ||
    Math.abs(overrides.tempo.topPauseSec - d.tempo.topPauseSec) > 1e-4 ||
    !areKeyframesEqual(overrides.keyframes, d.keyframes) ||
    !areCurvesEqual(overrides.parameterCurves, d.parameterCurves)
  );
}

const NON_INCLINE_BENCH_ARCHS = new Set([
  'ex_bulgarian_split_squat',
  'ex_bulgarian_split_squat_smith',
  'ex_affondi_bulgari_bilanciere',
  'ex_step_up_man',
  'ex_step_up_bilanciere',
  'ex_box_squat_bil',
  'ex_dip_panca_tricipiti',
  'ex_donkey_calf_raise',
  'ex_calf_raise_seduto_manubri',
  'ex_seated_calf_raise',
  'ex_rematore_manubrio_singolo',
  'ex_kickback_manubrio_panca',
  'ex_hip_thrust_bil',
  'ex_hip_thrust_macchina',
  'ex_hip_thrust_smith',
  'ex_hip_thrust_monopodalico',
  'ex_hip_thrust_manubrio',
  'ex_crunch_inverso_panca',
  'ex_crunch_declinata',
  'ex_pushup_declinati',
  'ex_pushup_inclinati_panca',
  'ex_iperestensioni_inversa_panca',
  'ex_leg_press_45',
  'ex_leg_press_orizzontale',
  'ex_leg_press_monopodalica',
  'ex_leg_press_calf_raise',
  'ex_hack_squat',
  'ex_lying_leg_curl',
  'ex_seated_leg_curl',
  'ex_leg_curl_seduto_unilaterale',
  'ex_leg_curl_sdraiato_unilaterale',
  'ex_leg_extension',
  'ex_leg_extension_unilaterale',
  'ex_curl_concentrato_man',
  'ex_curl_concentrato_cavo',
  'ex_curl_panca_scott',
  'ex_curl_panca_scott_cavo',
  'ex_preacher_curl_man',
  'ex_pulley_basso_bilaterale',
  'ex_pulley_basso_singolo',
  'ex_pulley_presa_larga',
  'ex_pulley_presa_inversa_cavo',
  'ex_pulley_cavo_corda_schiena',
  'ex_lat_machine_larga',
  'ex_lat_machine_neutra',
  'ex_lat_machine_supina',
  'ex_lat_machine_unilaterale',
  'ex_lat_machine_presa_stretta_v',
  'ex_lat_machine_presa_inversa_stretta',
  'ex_face_pull_seduto_cavo',
  'ex_chest_press_convergente',
  'ex_chest_press_inclinata',
  'ex_shoulder_press_macchina',
  'ex_alzate_laterali_macchina',
  'ex_pec_deck_fly',
  'ex_reverse_pec_deck',
  'ex_abductor_machine',
  'ex_db_seated_calf_raise',
  'ex_leg_press_45_calf_raise',
  'ex_bw_bulgarian_split_squat',
  'ex_band_leg_extension',
  'ex_db_leg_extension',
  'ex_db_lying_leg_curl',
  'ex_abs_bench_stretch_crunch',
  'ex_abs_dragon_flag_eccentric',
]);

const SMITH_EQUIVALENT_MAP: Record<string, string> = {
  ex_panca_piana_bil: 'ex_panca_piana_smith',
  ex_panca_piana_man: 'ex_panca_piana_smith',
  ex_panca_inclinata_bil: 'ex_panca_inclinata_smith',
  ex_spinte_inclinata_man: 'ex_panca_inclinata_smith',
  ex_panca_declinata_bil: 'ex_panca_declinata_smith',
  ex_spinte_declinata_man: 'ex_panca_declinata_smith',
  ex_panca_presa_stretta_bil: 'ex_panca_presa_stretta_smith',
  ex_back_squat_bil: 'ex_squat_smith',
  ex_front_squat_bil: 'ex_front_squat_smith',
  ex_bulgarian_split_squat: 'ex_bulgarian_split_squat_smith',
  ex_affondi_inversi_man: 'ex_affondi_inversi_smith',
  ex_stacco_rumeno_bil: 'ex_stacco_rumeno_smith',
  ex_hip_thrust_bil: 'ex_hip_thrust_smith',
  ex_military_press_bil: 'ex_shoulder_press_smith',
  ex_lento_avanti_man: 'ex_shoulder_press_smith',
  ex_rematore_bilanciere: 'ex_rematore_smith',
  ex_calf_raise_in_piedi: 'ex_calf_raise_smith',
  ex_scrollate_bilanciere: 'ex_scrollate_smith',
  ex_good_morning_bil: 'ex_good_morning_smith',
};

/**
 * Master pose evaluation pipeline for Ferro Motion:
 * 1) Evaluates 4-phase tempo + ROM bounds + bilateral/alternating/unilateral mode
 * 2) Syncs equipment overrides (Dumbbells, Smith machine with locked vertical rail X)
 * 3) Applies bench incline (with canonical flat->incline X alignment) + editor/keyframe offsets
 * 4) Applies anatomical proportions (femur/tibia/humerus/forearm ratios, height, sex)
 * 5) Re-solves 2-bone IK + post-override collision clearance so limb lengths, bench, and bar stay exact!
 */
export function solveMotionPose3D(
  exercise: Exercise,
  timelineU: number,
  options?: {
    sourcePoseId?: string;
    overrides?: MotionOverrideSpec;
    anatomy?: AnatomyConfig;
  }
): { pose: ExercisePose3D; tempoSample: TempoSample } {
  const overrides = options?.overrides ?? DEFAULT_MOTION_OVERRIDES;
  const anatomy = options?.anatomy ?? DEFAULT_ANATOMY_CONFIG;

  // Allow generated variants to inherit their parent biomechanical solver ID
  // and route Multipower (Smith) variants to native Smith archetypes when available
  const rawBaseId = options?.sourcePoseId ?? exercise.sourcePoseId ?? exercise.id;
  const resolvedSolverId =
    exercise.equipment === 'Multipower (Smith)' &&
    overrides.executionMode === 'bilateral' &&
    SMITH_EQUIVALENT_MAP[rawBaseId]
      ? SMITH_EQUIVALENT_MAP[rawBaseId]
      : rawBaseId;

  const solverExercise: Exercise =
    resolvedSolverId !== exercise.id
      ? { ...exercise, id: resolvedSolverId }
      : exercise;

  const cycleKind = getSolverCycleKind(solverExercise);
  const tempoSample = evaluateTempoPhase(timelineU, overrides.tempo, cycleKind);
  const mappedP = mapProgressWithRom(tempoSample.solverP, overrides, solverExercise.id);

  const basePose = clonePose(solveExercisePose3D(solverExercise, mappedP));
  const initialEquipmentKind = basePose.apparatus.barbell
    ? 'barbell'
    : basePose.apparatus.dumbbells
      ? 'dumbbells'
      : 'other';

  // Execution mode: alternating (180° phase shift on right side) or unilateral
  if (overrides.executionMode !== 'bilateral') {
    const startP = mapProgressWithRom(cycleKind === 'con_first' ? 0.5 : 0, overrides, solverExercise.id);
    const altU = (timelineU + 0.5) % 1;
    const altTempo = evaluateTempoPhase(altU, overrides.tempo, cycleKind);
    const altP = mapProgressWithRom(altTempo.solverP, overrides, solverExercise.id);

    // Rigid barbells cannot move asymmetrically: convert to independent dumbbells cleanly
    if (basePose.apparatus.barbell) {
      basePose.apparatus.barbell = undefined;
      basePose.apparatus.dumbbells = {
        left: cloneVec(basePose.wrists.left),
        right: cloneVec(basePose.wrists.right),
        axis: 'z',
      };
      if (
        basePose.apparatus.machine?.kind === 'bench_rack' ||
        basePose.apparatus.machine?.kind === 'smith_machine'
      ) {
        basePose.apparatus.machine = undefined;
      }
    }

    if (overrides.executionMode === 'alternating') {
      const altPose = solveExercisePose3D(solverExercise, altP);
      basePose.shoulders.right = cloneVec(altPose.shoulders.right);
      basePose.elbows.right = cloneVec(altPose.elbows.right);
      basePose.wrists.right = cloneVec(altPose.wrists.right);
      if (basePose.apparatus.dumbbells) {
        basePose.apparatus.dumbbells.right = cloneVec(altPose.wrists.right);
      }
      if (
        basePose.apparatus.machine?.kind === 'cable_towers' &&
        altPose.apparatus.machine?.kind === 'cable_towers' &&
        basePose.apparatus.machine.towers.length >= 2 &&
        altPose.apparatus.machine.towers.length >= 2
      ) {
        const rightTower = altPose.apparatus.machine.towers[1];
        if (rightTower.target) {
          basePose.apparatus.machine.towers[1].target = cloneVec(rightTower.target);
        }
        if (rightTower.attachment) {
          basePose.apparatus.machine.towers[1].attachment = JSON.parse(
            JSON.stringify(rightTower.attachment)
          );
        }
      }
    } else if (overrides.executionMode === 'unilateral_left') {
      const restPose = solveExercisePose3D(solverExercise, startP);
      basePose.shoulders.right = cloneVec(restPose.shoulders.right);
      basePose.elbows.right = cloneVec(restPose.elbows.right);
      basePose.wrists.right = cloneVec(restPose.wrists.right);
      if (basePose.apparatus.dumbbells) {
        basePose.apparatus.dumbbells.right = { x: 99, y: 0, z: 0 };
      }
      if (
        basePose.apparatus.machine?.kind === 'cable_towers' &&
        restPose.apparatus.machine?.kind === 'cable_towers' &&
        basePose.apparatus.machine.towers.length >= 2 &&
        restPose.apparatus.machine.towers.length >= 2
      ) {
        const restRight = restPose.apparatus.machine.towers[1];
        if (restRight.target) basePose.apparatus.machine.towers[1].target = cloneVec(restRight.target);
      }
    } else if (overrides.executionMode === 'unilateral_right') {
      const restPose = solveExercisePose3D(solverExercise, startP);
      basePose.shoulders.left = cloneVec(restPose.shoulders.left);
      basePose.elbows.left = cloneVec(restPose.elbows.left);
      basePose.wrists.left = cloneVec(restPose.wrists.left);
      if (basePose.apparatus.dumbbells) {
        basePose.apparatus.dumbbells.left = { x: 99, y: 0, z: 0 };
      }
      if (
        basePose.apparatus.machine?.kind === 'cable_towers' &&
        restPose.apparatus.machine?.kind === 'cable_towers' &&
        basePose.apparatus.machine.towers.length >= 2 &&
        restPose.apparatus.machine.towers.length >= 2
      ) {
        const restLeft = restPose.apparatus.machine.towers[0];
        if (restLeft.target) basePose.apparatus.machine.towers[0].target = cloneVec(restLeft.target);
      }
    }

    if (basePose.apparatus.cable && basePose.apparatus.cable.targets.length >= 2) {
      basePose.apparatus.cable.targets[0] = cloneVec(basePose.wrists.left);
      basePose.apparatus.cable.targets[1] = cloneVec(basePose.wrists.right);
    }
  }

  // Sample smooth keyframe offsets & multi-point parameter curves at current timeline U
  const kf = sampleKeyframeOffsets(timelineU, overrides.keyframes);
  const paramVal = (key: AnimatableParamKey): number =>
    evaluateParameterCurve(overrides.parameterCurves?.[key], overrides[key] ?? 0, timelineU);

  // Sync equipment override for variants (Dumbbells or Multipower/Smith Machine)
  let equipmentSwapped = false;
  let lockedSmithBarX: number | undefined = undefined;

  if (exercise.equipment === 'Manubri' && !basePose.apparatus.dumbbells) {
    equipmentSwapped = true;
    basePose.apparatus.barbell = undefined;
    basePose.apparatus.dumbbells = {
      left: cloneVec(basePose.wrists.left),
      right: cloneVec(basePose.wrists.right),
      axis: 'z',
    };
    if (
      basePose.apparatus.machine?.kind === 'bench_rack' ||
      basePose.apparatus.machine?.kind === 'smith_machine'
    ) {
      basePose.apparatus.machine = undefined;
    }
  } else if (
    exercise.equipment === 'Multipower (Smith)' &&
    overrides.executionMode === 'bilateral'
  ) {
    equipmentSwapped = initialEquipmentKind !== 'barbell' || basePose.apparatus.machine?.kind !== 'smith_machine';
    // Compute a frame-invariant vertical guide rail X from the neutral mid-rep pose so the Smith frame NEVER slides
    const refPose = solveExercisePose3D(solverExercise, 0.25);
    const refBarX = refPose.apparatus.barbell
      ? refPose.apparatus.barbell.center.x
      : (refPose.wrists.left.x + refPose.wrists.right.x) * 0.5;
    lockedSmithBarX = refBarX + overrides.handOffsetX;

    if (!basePose.apparatus.barbell) {
      const midW: Vec3 = {
        x: lockedSmithBarX,
        y: (basePose.wrists.left.y + basePose.wrists.right.y) * 0.5,
        z: (basePose.wrists.left.z + basePose.wrists.right.z) * 0.5,
      };
      const halfSpan = Math.max(
        0.58,
        Math.abs(basePose.wrists.right.z - basePose.wrists.left.z) * 0.5 + 0.34
      );
      basePose.apparatus.dumbbells = undefined;
      basePose.apparatus.barbell = {
        center: midW,
        halfLength: halfSpan,
        plateRadius: 0.18,
        plateThickness: 0.055,
      };
    } else {
      basePose.apparatus.barbell.center.x = lockedSmithBarX;
    }

    const smithBarY = basePose.apparatus.barbell
      ? basePose.apparatus.barbell.center.y
      : (basePose.wrists.left.y + basePose.wrists.right.y) * 0.5;

    basePose.apparatus.machine = {
      kind: 'smith_machine',
      barX: lockedSmithBarX,
      barY: smithBarY,
      rackWidth: 1.24,
    };
  }

  // Bench Incline override (only on reclining/press/seated torso benches — never on rear-foot/prone/leg-machine benches)
  let inclineDeltaRad = 0;
  const bench = basePose.apparatus.bench;
  const isAdjustableTorsoBench =
    Boolean(bench) &&
    exercise.equipment !== 'Macchina Isotonica' &&
    !NON_INCLINE_BENCH_ARCHS.has(solverExercise.id) &&
    basePose.orientation !== 'prone' &&
    bench!.kind !== 'hip_thrust' &&
    bench!.kind !== 'preacher' &&
    bench!.kind !== 'chest_pad' &&
    bench!.kind !== 'prone_pad' &&
    basePose.apparatus.machine?.kind !== 'leg_rotary' &&
    basePose.apparatus.machine?.kind !== 'hack_squat';

  if (overrides.benchInclineDeg !== null && isAdjustableTorsoBench && bench) {
    const prevAngle = bench.backAngleDeg;
    const targetAngle = clamp(overrides.benchInclineDeg, -15, 85);

    // If converting a flat supine press (head at +X, feet at -X) to an incline bench (> 8°),
    // mirror X into Ferro's canonical incline coordinate convention (head toward -X, feet toward +X)
    if (
      targetAngle > 8 &&
      basePose.orientation === 'supine' &&
      basePose.neckBase.x > basePose.pelvisCenter.x
    ) {
      mirrorPoseX(basePose);
      basePose.orientation = 'upright';
      bench.seatLength = 0.44;
      bench.seatPos = { x: basePose.pelvisCenter.x, y: bench.seatPos.y, z: 0 };
      bench.backLength = 0.68;
      if (lockedSmithBarX !== undefined) {
        lockedSmithBarX = -lockedSmithBarX;
      }
    }

    // With head pointing toward -X (canonical incline), increasing backrest angle rotates torso UPWARD by -deltaRad;
    // with head pointing toward +X (flat/decline supine), rotating upward is +deltaRad.
    const headSignX = basePose.neckBase.x < basePose.pelvisCenter.x ? -1 : 1;
    inclineDeltaRad = headSignX * (((targetAngle - prevAngle) * Math.PI) / 180);

    bench.backAngleDeg = targetAngle;
    bench.backCenterOverride = undefined;
    if (targetAngle > 8) {
      bench.kind = 'incline';
    } else if (targetAngle < -4) {
      bench.kind = 'decline';
    } else {
      bench.kind = 'flat';
    }
  }

  // 1) Pelvis height & knee depth override (clamped safely above bench seat when seated/lying)
  const pelvisDy = paramVal('kneeDepthOffsetM') + kf.pelvisYOffset;
  if (Math.abs(pelvisDy) > 1e-4) {
    let minY = basePose.orientation === 'upright' ? 0.36 : 0.14;
    if (basePose.apparatus.bench) {
      const bLen = basePose.apparatus.bench.seatLength ?? 0.44;
      const nearSeat = Math.abs(basePose.pelvisCenter.x - basePose.apparatus.bench.seatPos.x) < bLen * 0.65 + 0.18;
      if (isAdjustableTorsoBench || nearSeat) {
        // Seated/lying athlete cannot sink downward through a solid bench pad
        minY = Math.max(minY, basePose.pelvisCenter.y, basePose.apparatus.bench.seatPos.y + 0.115);
      }
    }
    const clampedDy = Math.max(minY - basePose.pelvisCenter.y, pelvisDy);
    basePose.pelvisCenter.y += clampedDy;
    basePose.neckBase.y += clampedDy;
    basePose.head.y += clampedDy;
    basePose.hips.left.y += clampedDy;
    basePose.hips.right.y += clampedDy;
    basePose.shoulders.left.y += clampedDy;
    basePose.shoulders.right.y += clampedDy;
    basePose.elbows.left.y += clampedDy;
    basePose.elbows.right.y += clampedDy;
    basePose.wrists.left.y += clampedDy;
    basePose.wrists.right.y += clampedDy;
    if (basePose.apparatus.barbell) basePose.apparatus.barbell.center.y += clampedDy;
    if (basePose.apparatus.dumbbells) {
      if (Math.abs(basePose.apparatus.dumbbells.left.x) < 20)
        basePose.apparatus.dumbbells.left.y += clampedDy;
      if (Math.abs(basePose.apparatus.dumbbells.right.x) < 20)
        basePose.apparatus.dumbbells.right.y += clampedDy;
    }
  }

  // 2) Torso lean + hip hinge + bench incline rotation around pelvis
  let userTorsoDeg = paramVal('torsoLeanOffsetDeg') + paramVal('hipHingeOffsetDeg') + kf.torsoLeanDeg;
  // Prevent supine flat-bench head/thorax from rotating downward THROUGH the bench upholstery
  if (
    basePose.orientation === 'supine' &&
    basePose.apparatus.bench &&
    basePose.apparatus.bench.kind === 'flat' &&
    Math.abs(inclineDeltaRad) < 1e-4
  ) {
    const headSignX = basePose.neckBase.x >= basePose.pelvisCenter.x ? 1 : -1;
    // Rotating head downward into bench has sign (-headSignX)
    if (userTorsoDeg * headSignX < 0) {
      userTorsoDeg = 0;
    }
  }
  const totalTorsoRad = (userTorsoDeg * Math.PI) / 180 + inclineDeltaRad;

  if (Math.abs(totalTorsoRad) > 1e-4) {
    const pivot = cloneVec(basePose.pelvisCenter);
    const oldNeck = cloneVec(basePose.neckBase);
    basePose.neckBase = rotatePointAroundZ(basePose.neckBase, pivot, totalTorsoRad);
    basePose.head = rotatePointAroundZ(basePose.head, pivot, totalTorsoRad);
    basePose.shoulders.left = rotatePointAroundZ(basePose.shoulders.left, pivot, totalTorsoRad);
    basePose.shoulders.right = rotatePointAroundZ(basePose.shoulders.right, pivot, totalTorsoRad);

    // Move arms smoothly with shoulder translation when bench incline changes
    const neckDelta = subV(basePose.neckBase, oldNeck);
    if (Math.abs(inclineDeltaRad) > 1e-4) {
      basePose.elbows.left = addV(basePose.elbows.left, neckDelta);
      basePose.elbows.right = addV(basePose.elbows.right, neckDelta);
      basePose.wrists.left = addV(basePose.wrists.left, neckDelta);
      basePose.wrists.right = addV(basePose.wrists.right, neckDelta);
    }
  }

  // 2b) Spinal articulation: Lumbar Arch (lordosis/retroversion) & Sternum Closure (thoracic flexion/crunch)
  const totalLumbarArch = paramVal('lumbarArchOffsetM') + kf.lumbarArchDelta;
  const totalSternumClosure = paramVal('sternumClosureM') + kf.sternumClosureDelta;

  if (Math.abs(totalLumbarArch) > 1e-4 || Math.abs(totalSternumClosure) > 1e-4) {
    // In anatomyAtlas3d.ts, negative lumbarCurveOffsetM arches spine anteriorly (lordosis),
    // while positive lumbar/thoracicCurveOffsetM bows spine posteriorly into flexion (C-curl / crunch).
    basePose.lumbarCurveOffsetM = clamp(
      (basePose.lumbarCurveOffsetM || 0) - totalLumbarArch + totalSternumClosure * 0.42,
      -0.14,
      0.20
    );
    basePose.thoracicCurveOffsetM = clamp(
      (basePose.thoracicCurveOffsetM || 0) + totalSternumClosure - totalLumbarArch * 0.22,
      -0.10,
      0.24
    );

    // Sternum closure also brings the upper ribcage/cervical spine subtly toward the anterior pelvis
    // (pure rib-to-pelvis flexion for crunches) while keeping head clear of flat/decline benches.
    if (Math.abs(totalSternumClosure) > 1e-4) {
      const torsoVec = subV(basePose.neckBase, basePose.pelvisCenter);
      const tUp = normV(torsoVec, { x: 0, y: 1, z: 0 });
      const rawAnt =
        basePose.orientation === 'supine'
          ? { x: -tUp.y, y: tUp.x, z: 0 }
          : { x: tUp.y, y: -tUp.x, z: 0 };
      const tAnt = normV(rawAnt, basePose.orientation === 'supine' ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 });

      const benchKind = basePose.apparatus.bench?.kind;
      const onSupineFlatBench = basePose.orientation === 'supine' && benchKind === 'flat';
      const anteriorBracedOnPad =
        (basePose.orientation === 'prone' && Boolean(benchKind)) ||
        benchKind === 'preacher' ||
        benchKind === 'chest_pad';

      let safeClosure = totalSternumClosure;
      if (onSupineFlatBench && safeClosure < 0) safeClosure = 0;
      if (anteriorBracedOnPad && safeClosure > 0) safeClosure = 0;

      if (Math.abs(safeClosure) > 1e-4) {
        // Gentle rib-to-pelvis curl of upper sternum/shoulders along anterior vector + cervical chin-tuck
        const upperShift = addV(scaleV(tAnt, safeClosure * 0.22), scaleV(tUp, -Math.max(0, safeClosure) * 0.12));
        basePose.neckBase = addV(basePose.neckBase, upperShift);
        basePose.shoulders.left = addV(basePose.shoulders.left, upperShift);
        basePose.shoulders.right = addV(basePose.shoulders.right, upperShift);
        basePose.elbows.left = addV(basePose.elbows.left, upperShift);
        basePose.elbows.right = addV(basePose.elbows.right, upperShift);
        basePose.head = addV(basePose.head, upperShift);

        const headSign = basePose.orientation === 'supine' ? 1 : -1;
        const headCurlRad = headSign * clamp(safeClosure * 1.9, -0.18, 0.42);
        basePose.head = rotatePointAroundZ(basePose.head, basePose.neckBase, headCurlRad);
      }
    }
  }

  // 3) Hand placement, shoulder angle, grip width, elbow flare
  const handDx = paramVal('handOffsetX') + kf.handOffsetX;
  const handDy = paramVal('handOffsetY') + kf.handOffsetY;
  const gripDelta = paramVal('gripWidthDeltaM') + kf.gripWidthDelta;
  const shoulderRad = (paramVal('shoulderAngleOffsetDeg') * Math.PI) / 180;
  const flareRad = ((paramVal('elbowFlareOffsetDeg') + kf.elbowFlareDeg) * Math.PI) / 180;

  // Apply sex-based shoulder & hip width morphing
  const sexShoulderFactor = anatomy.sex === 'female' ? 0.9 : 1.0;
  const sexHipFactor = anatomy.sex === 'female' ? 1.08 : 1.0;

  basePose.shoulders.left.z *= sexShoulderFactor;
  basePose.shoulders.right.z *= sexShoulderFactor;
  basePose.hips.left.z *= sexHipFactor;
  basePose.hips.right.z *= sexHipFactor;

  const targetUpperArm = 0.30 * anatomy.humerusRatio;
  const targetForearm = 0.27 * anatomy.forearmRatio;
  const targetThigh = 0.42 * anatomy.femurRatio;
  const targetShin = 0.37 * anatomy.tibiaRatio;

  const hasArmOverrides =
    Math.abs(handDx) > 1e-4 ||
    Math.abs(handDy) > 1e-4 ||
    Math.abs(gripDelta) > 1e-4 ||
    Math.abs(shoulderRad) > 1e-4 ||
    Math.abs(flareRad) > 1e-4 ||
    Math.abs(totalTorsoRad) > 1e-4 ||
    Math.abs(totalSternumClosure) > 1e-4 ||
    Math.abs(anatomy.humerusRatio - 1) > 1e-3 ||
    Math.abs(anatomy.forearmRatio - 1) > 1e-3 ||
    anatomy.sex !== 'male' ||
    lockedSmithBarX !== undefined;

  if (hasArmOverrides) {
    const origGapZ = basePose.wrists.right.z - basePose.wrists.left.z;
    const midWristY = (basePose.wrists.left.y + basePose.wrists.right.y) * 0.5;
    // Prevent close-grip overrides from ever crossing left and right hands (including clasped/rotational poses)
    const safeGripDelta =
      gripDelta < 0
        ? origGapZ <= 0.09
          ? 0
          : Math.max(gripDelta, -(origGapZ - 0.09))
        : gripDelta;

    for (const side of ['left', 'right'] as const) {
      const sign = side === 'right' ? 1 : -1;
      const sh = basePose.shoulders[side];
      const origZ = basePose.wrists[side].z;
      let targetW = cloneVec(basePose.wrists[side]);

      if (Math.abs(shoulderRad) > 1e-4) {
        targetW = rotatePointAroundZ(targetW, sh, shoulderRad);
      }
      if (lockedSmithBarX !== undefined) {
        targetW.x = lockedSmithBarX;
        targetW.y = midWristY + handDy;
      } else {
        targetW.x += handDx;
        targetW.y += handDy;
      }
      targetW.z += sign * safeGripDelta * 0.5;
      if (origZ * sign > 0.02 && targetW.z * sign < 0.045) {
        targetW.z = sign * 0.045;
      }

      const pole = cloneVec(basePose.elbows[side]);
      pole.z += sign * Math.sin(flareRad) * 0.28;
      pole.y += Math.sin(flareRad) * 0.08;

      const solved = solveTwoBoneIK(sh, targetW, targetUpperArm, targetForearm, pole);
      basePose.elbows[side] = solved.mid;
      basePose.wrists[side] = solved.end;
    }

    // Re-sync held apparatus (barbell, dumbbells, cables, machine handles) to solved wrists
    if (basePose.apparatus.barbell) {
      if (solverExercise.id === 'ex_squat_zercher_bil') {
        const midElX = (basePose.elbows.left.x + basePose.elbows.right.x) * 0.5;
        const midElY = (basePose.elbows.left.y + basePose.elbows.right.y) * 0.5;
        basePose.apparatus.barbell.center = {
          x: lockedSmithBarX !== undefined ? lockedSmithBarX : midElX + 0.055,
          y: midElY + 0.075,
          z: 0,
        };
      } else {
        basePose.apparatus.barbell.center = {
          x:
            lockedSmithBarX !== undefined
              ? lockedSmithBarX
              : (basePose.wrists.left.x + basePose.wrists.right.x) * 0.5,
          y: (basePose.wrists.left.y + basePose.wrists.right.y) * 0.5,
          z: (basePose.wrists.left.z + basePose.wrists.right.z) * 0.5,
        };
      }
      const halfSpan = Math.abs(basePose.wrists.right.z - basePose.wrists.left.z) * 0.5;
      basePose.apparatus.barbell.halfLength = Math.max(
        basePose.apparatus.barbell.halfLength,
        halfSpan + 0.32
      );
      if (basePose.apparatus.machine?.kind === 'smith_machine') {
        basePose.apparatus.machine.barX =
          lockedSmithBarX !== undefined ? lockedSmithBarX : basePose.apparatus.barbell.center.x;
        basePose.apparatus.machine.barY = basePose.apparatus.barbell.center.y;
      }
    }
    if (basePose.apparatus.dumbbells && !basePose.apparatus.dumbbells.fixedPosition) {
      if (Math.abs(basePose.apparatus.dumbbells.left.x) < 20) {
        basePose.apparatus.dumbbells.left = cloneVec(basePose.wrists.left);
      }
      if (Math.abs(basePose.apparatus.dumbbells.right.x) < 20) {
        basePose.apparatus.dumbbells.right = cloneVec(basePose.wrists.right);
      }
    }
    if (basePose.apparatus.cable && basePose.apparatus.cable.targets.length >= 2) {
      basePose.apparatus.cable.targets[0] = cloneVec(basePose.wrists.left);
      basePose.apparatus.cable.targets[1] = cloneVec(basePose.wrists.right);
    }
  }

  // 4) Foot stance & leg proportions IK
  const footStance = paramVal('footStanceDeltaM');
  const footDx = paramVal('footOffsetX');
  const kneeFlexDelta = kf.kneeFlexDelta;

  const hasLegOverrides =
    Math.abs(footStance) > 1e-4 ||
    Math.abs(footDx) > 1e-4 ||
    Math.abs(pelvisDy) > 1e-4 ||
    Math.abs(kneeFlexDelta) > 1e-4 ||
    Math.abs(anatomy.femurRatio - 1) > 1e-3 ||
    Math.abs(anatomy.tibiaRatio - 1) > 1e-3 ||
    anatomy.sex !== 'male';

  if (hasLegOverrides) {
    const solveBothLegs = () => {
      for (const side of ['left', 'right'] as const) {
        const sign = side === 'right' ? 1 : -1;
        const hip = basePose.hips[side];
        const oldAnkle = cloneVec(basePose.ankles[side]);
        const targetAnkle: Vec3 = {
          x: oldAnkle.x + footDx,
          y: oldAnkle.y,
          z: oldAnkle.z + sign * footStance * 0.5,
        };
        const pole = cloneVec(basePose.knees[side]);
        pole.x += kneeFlexDelta;
        pole.z += sign * footStance * 0.25;

        const solved = solveTwoBoneIK(hip, targetAnkle, targetThigh, targetShin, pole);
        const ankleShift = subV(solved.end, oldAnkle);
        basePose.knees[side] = solved.mid;
        basePose.ankles[side] = solved.end;
        basePose.footHeels[side] = addV(basePose.footHeels[side], ankleShift);
        basePose.footToes[side] = addV(basePose.footToes[side], ankleShift);
        // Keep grounded feet cleanly on or above y=0
        const minFootY = Math.min(basePose.footHeels[side].y, basePose.footToes[side].y);
        if (minFootY < 0.005) {
          const lift = 0.005 - minFootY;
          basePose.footHeels[side].y += lift;
          basePose.footToes[side].y += lift;
        }
      }
    };

    solveBothLegs();

    // If elongated femurs/tibiae push a kneeling or split-squat knee below the floor plane,
    // lift pelvis/upper-body cleanly and re-solve leg IK so femur & tibia lengths stay exact.
    const minKneeY = Math.min(basePose.knees.left.y, basePose.knees.right.y);
    if (minKneeY < 0.056) {
      const kneeLift = 0.056 - minKneeY;
      basePose.pelvisCenter.y += kneeLift;
      basePose.neckBase.y += kneeLift;
      basePose.head.y += kneeLift;
      basePose.hips.left.y += kneeLift;
      basePose.hips.right.y += kneeLift;
      basePose.shoulders.left.y += kneeLift;
      basePose.shoulders.right.y += kneeLift;
      basePose.elbows.left.y += kneeLift;
      basePose.elbows.right.y += kneeLift;
      basePose.wrists.left.y += kneeLift;
      basePose.wrists.right.y += kneeLift;
      basePose.knees.left.y += kneeLift;
      basePose.knees.right.y += kneeLift;
      if (basePose.apparatus.barbell) basePose.apparatus.barbell.center.y += kneeLift;
      if (basePose.apparatus.dumbbells) {
        if (Math.abs(basePose.apparatus.dumbbells.left.x) < 20)
          basePose.apparatus.dumbbells.left.y += kneeLift;
        if (Math.abs(basePose.apparatus.dumbbells.right.x) < 20)
          basePose.apparatus.dumbbells.right.y += kneeLift;
      }
      if (basePose.apparatus.machine?.kind === 'smith_machine') {
        basePose.apparatus.machine.barY += kneeLift;
      }
      // Re-solve with lifted hips (zero extra footDx/footStance on second pass)
      for (const side of ['left', 'right'] as const) {
        const oldAnkle = cloneVec(basePose.ankles[side]);
        const solved = solveTwoBoneIK(
          basePose.hips[side],
          oldAnkle,
          targetThigh,
          targetShin,
          basePose.knees[side]
        );
        const ankleShift = subV(solved.end, oldAnkle);
        basePose.knees[side] = solved.mid;
        basePose.ankles[side] = solved.end;
        basePose.footHeels[side] = addV(basePose.footHeels[side], ankleShift);
        basePose.footToes[side] = addV(basePose.footToes[side], ankleShift);
        const minFootY = Math.min(basePose.footHeels[side].y, basePose.footToes[side].y);
        if (minFootY < 0.005) {
          const lift = 0.005 - minFootY;
          basePose.footHeels[side].y += lift;
          basePose.footToes[side].y += lift;
        }
      }
    }
  }

  // 5) Cable & pulley placement overrides
  if (Math.abs(overrides.cablePulleyYOffset) > 1e-4 || Math.abs(overrides.cableTowerXOffset) > 1e-4) {
    if (basePose.apparatus.cable) {
      for (const a of basePose.apparatus.cable.anchors) {
        a.y = clamp(a.y + overrides.cablePulleyYOffset, 0.14, 2.25);
        a.x += overrides.cableTowerXOffset;
      }
    }
    if (basePose.apparatus.machine?.kind === 'cable_towers') {
      for (const tw of basePose.apparatus.machine.towers) {
        tw.pulleyY = clamp(tw.pulleyY + overrides.cablePulleyYOffset, 0.16, 2.25);
        tw.x += overrides.cableTowerXOffset;
      }
    }
  }

  // 6) Global height scaling anchored at floor (y=0)
  const heightScale = anatomy.heightScale;
  if (Math.abs(heightScale - 1) > 1e-3) {
    const s = heightScale;
    const scalePt = (p: Vec3) => {
      p.x *= s;
      p.y *= s;
      p.z *= s;
    };
    scalePt(basePose.pelvisCenter);
    scalePt(basePose.neckBase);
    scalePt(basePose.head);
    scalePt(basePose.shoulders.left);
    scalePt(basePose.shoulders.right);
    scalePt(basePose.elbows.left);
    scalePt(basePose.elbows.right);
    scalePt(basePose.wrists.left);
    scalePt(basePose.wrists.right);
    scalePt(basePose.hips.left);
    scalePt(basePose.hips.right);
    scalePt(basePose.knees.left);
    scalePt(basePose.knees.right);
    scalePt(basePose.ankles.left);
    scalePt(basePose.ankles.right);
    scalePt(basePose.footHeels.left);
    scalePt(basePose.footHeels.right);
    scalePt(basePose.footToes.left);
    scalePt(basePose.footToes.right);
    if (basePose.apparatus.barbell) scalePt(basePose.apparatus.barbell.center);
    if (basePose.apparatus.dumbbells) {
      if (Math.abs(basePose.apparatus.dumbbells.left.x) < 20)
        scalePt(basePose.apparatus.dumbbells.left);
      if (Math.abs(basePose.apparatus.dumbbells.right.x) < 20)
        scalePt(basePose.apparatus.dumbbells.right);
    }
    if (basePose.apparatus.bench) {
      scalePt(basePose.apparatus.bench.seatPos);
      if (basePose.apparatus.bench.backCenterOverride) {
        scalePt(basePose.apparatus.bench.backCenterOverride);
      }
      // Compensate constant unscaled foam/body-radius margin uniformly across all frames when scaling shorter
      if (s < 1) {
        const comp = (1 - s) * 0.42;
        if (basePose.apparatus.bench.kind === 'hip_thrust') {
          basePose.apparatus.bench.seatPos.y = Math.max(
            0.2,
            basePose.apparatus.bench.seatPos.y - comp
          );
        } else if (basePose.apparatus.bench.kind === 'decline') {
          basePose.apparatus.bench.seatPos.y = Math.max(
            0.22,
            basePose.apparatus.bench.seatPos.y - comp * 1.15
          );
        } else if (solverExercise.id.includes('bulgar')) {
          basePose.apparatus.bench.seatPos.x -= (1 - s) * 0.28;
        }
      }
    }
    if (basePose.apparatus.calfBlock) {
      basePose.apparatus.calfBlock.x *= s;
      basePose.apparatus.calfBlock.y *= s;
    }
    if (basePose.apparatus.cable) {
      for (const a of basePose.apparatus.cable.anchors) scalePt(a);
      for (const t of basePose.apparatus.cable.targets) scalePt(t);
    }
    if (basePose.apparatus.resistanceBand) {
      for (const seg of basePose.apparatus.resistanceBand.segments) {
        scalePt(seg.from);
        scalePt(seg.to);
      }
      if (basePose.apparatus.resistanceBand.anchorMarker) {
        scalePt(basePose.apparatus.resistanceBand.anchorMarker);
      }
    }
    if (basePose.apparatus.machine?.kind === 'smith_machine') {
      basePose.apparatus.machine.barX *= s;
      basePose.apparatus.machine.barY *= s;
      if (lockedSmithBarX !== undefined) lockedSmithBarX *= s;
    } else if (basePose.apparatus.machine?.kind === 'cable_towers') {
      for (const tw of basePose.apparatus.machine.towers) {
        tw.x *= s;
        tw.pulleyY *= s;
        tw.z *= s;
        if (tw.target) scalePt(tw.target);
      }
    }
    basePose.cameraTarget.y *= s;
    basePose.cameraDist *= 0.65 + 0.35 * s;
  }

  // 7) Post-override biomechanical clearance pass (prevents barbell/dumbbell/cable/elbow/bench/floor piercing)
  const needsClearance =
    hasArmOverrides ||
    hasLegOverrides ||
    equipmentSwapped ||
    Math.abs(inclineDeltaRad) > 1e-4 ||
    Math.abs(totalTorsoRad) > 1e-4 ||
    Math.abs(totalLumbarArch) > 1e-4 ||
    Math.abs(totalSternumClosure) > 1e-4 ||
    Math.abs(overrides.cablePulleyYOffset) > 1e-4 ||
    Math.abs(overrides.cableTowerXOffset) > 1e-4 ||
    Math.abs(heightScale - 1) > 1e-3 ||
    overrides.executionMode !== 'bilateral';

  if (needsClearance) {
    enforcePoseClearance(basePose, solverExercise.id, {
      upperArmLen: targetUpperArm * heightScale,
      forearmLen: targetForearm * heightScale,
      lockSmithBarX: lockedSmithBarX,
    });
    // Final re-sync of cable targets to cleared wrist positions
    if (basePose.apparatus.cable && basePose.apparatus.cable.targets.length >= 2) {
      basePose.apparatus.cable.targets[0] = cloneVec(basePose.wrists.left);
      basePose.apparatus.cable.targets[1] = cloneVec(basePose.wrists.right);
    }
  }

  // Update telemetry phase to match 4-phase tempo
  basePose.telemetry.phase =
    tempoSample.phase === 'bottom_pause' || tempoSample.phase === 'top_pause'
      ? 'peak'
      : tempoSample.phase;

  return { pose: basePose, tempoSample };
}
