import type { Exercise } from './gym';

export type ApprovalStatus = 'draft' | 'auto_passed' | 'reviewed' | 'approved';

export type ExecutionMode =
  | 'bilateral'
  | 'alternating'
  | 'unilateral_left'
  | 'unilateral_right';

export type AnatomyModelSex = 'male' | 'female';
export type AnatomyViewMode = 'ecorche' | 'skeleton' | 'simplified' | 'xray';

export type CameraPresetId = 'hero' | 'front' | 'side' | 'back' | 'top';

export interface TempoPhases {
  eccentricSec: number; // Phase 1: lowering / lengthening
  bottomPauseSec: number; // Phase 2: stretch / bottom isometric pause
  concentricSec: number; // Phase 3: lifting / shortening
  topPauseSec: number; // Phase 4: peak / top isometric pause
}

export interface KeyframeAdjustment {
  id: string;
  p: number; // normalized cycle time 0..1
  label: string;
  pelvisYOffset: number; // meters (-0.25 .. +0.25)
  torsoLeanDeg: number; // degrees (-30 .. +30)
  handOffsetX: number; // meters (-0.25 .. +0.25)
  handOffsetY: number; // meters (-0.25 .. +0.25)
  gripWidthDelta: number; // meters (-0.18 .. +0.18)
  elbowFlareDeg: number; // degrees (-25 .. +25)
  kneeFlexDelta: number; // meters (-0.15 .. +0.15)
  lumbarArchDelta?: number; // meters (-0.10 .. +0.10; + = lordosis/arch, - = lumbar flexion)
  sternumClosureDelta?: number; // meters (-0.08 .. +0.16; + = sternum closure/crunch, - = chest open)
}

export type AnimatableParamKey =
  | 'torsoLeanOffsetDeg'
  | 'shoulderAngleOffsetDeg'
  | 'elbowFlareOffsetDeg'
  | 'hipHingeOffsetDeg'
  | 'kneeDepthOffsetM'
  | 'lumbarArchOffsetM'
  | 'sternumClosureM'
  | 'gripWidthDeltaM'
  | 'handOffsetX'
  | 'handOffsetY'
  | 'footStanceDeltaM'
  | 'footOffsetX';

export interface CurvePoint {
  id: string;
  p: number; // normalized cycle progress 0..1 (0 = Iniziale, 0.5 = Centrale, 1 = Finale)
  value: number; // parameter offset value in native units (deg or m)
  label?: string;
}

export interface MotionOverrideSpec {
  startProgress: number; // 0 .. 0.45
  endProgress: number; // 0.55 .. 1.0
  romScale: number; // 0.45 .. 1.25
  torsoLeanOffsetDeg: number; // -35 .. +35
  shoulderAngleOffsetDeg: number; // -30 .. +30
  elbowFlareOffsetDeg: number; // -30 .. +30
  hipHingeOffsetDeg: number; // -25 .. +25
  lumbarArchOffsetM: number; // -0.10 .. +0.10 (+ = lordosis/arch, - = lumbar flexion/retroversion)
  sternumClosureM: number; // -0.08 .. +0.16 (+ = sternum-to-pelvis crunch closure, - = thoracic extension)
  kneeDepthOffsetM: number; // -0.18 .. +0.18
  handOffsetX: number; // -0.25 .. +0.25
  handOffsetY: number; // -0.25 .. +0.25
  gripWidthDeltaM: number; // -0.20 .. +0.25
  footStanceDeltaM: number; // -0.14 .. +0.20
  footOffsetX: number; // -0.20 .. +0.20
  benchInclineDeg: number | null; // null = inherit default; -15..85 overrides bench incline
  cablePulleyYOffset: number; // -0.60 .. +0.60
  cableTowerXOffset: number; // -0.45 .. +0.45
  executionMode: ExecutionMode;
  tempo: TempoPhases;
  keyframes: KeyframeAdjustment[];
  parameterCurves?: Partial<Record<AnimatableParamKey, CurvePoint[]>>;
}

export interface AnatomyConfig {
  sex: AnatomyModelSex;
  heightScale: number; // 0.88 .. 1.14 (1.00 = 172cm)
  femurRatio: number; // 0.85 .. 1.18
  tibiaRatio: number; // 0.85 .. 1.18
  humerusRatio: number; // 0.85 .. 1.18
  forearmRatio: number; // 0.85 .. 1.18
  displayMode: AnatomyViewMode;
  showPrimaryMuscles: boolean;
  showSecondaryMuscles: boolean;
  showEquipment: boolean;
  transparentGroups: string[]; // atlas group IDs rendered semi-transparent to expose deep motion
}

export interface AuditFinding {
  id: string;
  category:
    | 'collision'
    | 'contact'
    | 'grounding'
    | 'continuity'
    | 'camera'
    | 'coherence';
  severity: 'error' | 'warning';
  frameP?: number;
  message: string;
}

export interface ExerciseAuditReport {
  exerciseId: string;
  ranAtIso: string;
  passed: boolean;
  errorCount: number;
  warningCount: number;
  checks: {
    collisions: boolean;
    limbContact: boolean;
    footGrounding: boolean;
    continuity: boolean;
    cameraFraming: boolean;
    coherence: boolean;
  };
  findings: AuditFinding[];
}

export type GizmoHandleId = 'hands' | 'feet' | 'pelvis';

export interface MotionExerciseRecord {
  exercise: Exercise;
  sourcePoseId: string; // base solver ID (useful when this record is a generated variant)
  parentExerciseId?: string;
  variantLabel?: string;
  version: string;
  status: ApprovalStatus;
  reviewerNote: string;
  updatedAtIso: string;
  modified: boolean;
  overrides: MotionOverrideSpec;
  lastAudit?: ExerciseAuditReport;
  lastExportedHash?: string;
  lastExportedAtIso?: string;
}

export type StudioTab = 'gallery' | 'editor' | 'quality' | 'export' | 'opensource';

export type ExportFormatId =
  | 'mp4'
  | 'webm'
  | 'glb'
  | 'json'
  | 'html'
  | 'webp'
  | 'png_transparent'
  | 'png_sequence';

export interface ExportJobConfig {
  format: ExportFormatId;
  width: number;
  height: number;
  fps: number;
  backgroundMode: 'dark' | 'light' | 'transparent' | 'custom';
  customBgColor: string;
  cameraPreset: CameraPresetId;
  durationSec: number;
  highlightMode: 'primary_secondary' | 'primary_only' | 'neutral';
  showEquipment: boolean;
  displayMode: AnatomyViewMode;
}

export const DEFAULT_TEMPO: TempoPhases = {
  eccentricSec: 2.4,
  bottomPauseSec: 0.2,
  concentricSec: 0.8,
  topPauseSec: 0.2,
};

export const DEFAULT_MOTION_OVERRIDES: MotionOverrideSpec = {
  startProgress: 0,
  endProgress: 1,
  romScale: 1,
  torsoLeanOffsetDeg: 0,
  shoulderAngleOffsetDeg: 0,
  elbowFlareOffsetDeg: 0,
  hipHingeOffsetDeg: 0,
  lumbarArchOffsetM: 0,
  sternumClosureM: 0,
  kneeDepthOffsetM: 0,
  handOffsetX: 0,
  handOffsetY: 0,
  gripWidthDeltaM: 0,
  footStanceDeltaM: 0,
  footOffsetX: 0,
  benchInclineDeg: null,
  cablePulleyYOffset: 0,
  cableTowerXOffset: 0,
  executionMode: 'bilateral',
  tempo: { ...DEFAULT_TEMPO },
  keyframes: [],
  parameterCurves: {},
};

export const DEFAULT_ANATOMY_CONFIG: AnatomyConfig = {
  sex: 'male',
  heightScale: 1.0,
  femurRatio: 1.0,
  tibiaRatio: 1.0,
  humerusRatio: 1.0,
  forearmRatio: 1.0,
  displayMode: 'ecorche',
  showPrimaryMuscles: true,
  showSecondaryMuscles: true,
  showEquipment: true,
  transparentGroups: [],
};

export const DEFAULT_EXPORT_CONFIG: ExportJobConfig = {
  format: 'mp4',
  width: 480,
  height: 480,
  fps: 20,
  backgroundMode: 'dark',
  customBgColor: '#090C12',
  cameraPreset: 'hero',
  durationSec: 3.6,
  highlightMode: 'primary_secondary',
  showEquipment: true,
  displayMode: 'ecorche',
};

export const APPROVAL_STATUS_META: Record<
  ApprovalStatus,
  { label: string; description: string; color: string; dotColor: string }
> = {
  draft: {
    label: 'Bozza',
    description: 'Movimento in preparazione o variante appena creata',
    color: 'text-slate-300',
    dotColor: 'bg-slate-400',
  },
  auto_passed: {
    label: 'Test superati',
    description: 'Controlli geometrici e biomeccanici automatici superati',
    color: 'text-amber-400',
    dotColor: 'bg-amber-400',
  },
  reviewed: {
    label: 'Revisionato',
    description: 'Controllato visivamente da un revisore umano',
    color: 'text-sky-400',
    dotColor: 'bg-sky-400',
  },
  approved: {
    label: 'Approvato',
    description: 'Verificato e pronto per la distribuzione in GymEngine e nel catalogo',
    color: 'text-emerald-400',
    dotColor: 'bg-emerald-400',
  },
};

export const TRANSPARENCY_DISTRICTS: { id: string; label: string }[] = [
  { id: 'deltoids', label: 'Deltoidi' },
  { id: 'pectorals', label: 'Pettorali' },
  { id: 'trapezius', label: 'Trapezio' },
  { id: 'lats', label: 'Dorsali' },
  { id: 'obliques', label: 'Obliqui' },
  { id: 'quadriceps', label: 'Quadricipiti' },
  { id: 'gluteus', label: 'Glutei' },
  { id: 'biceps', label: 'Bicipiti' },
  { id: 'triceps', label: 'Tricipiti' },
];
