import type { EquipmentType, Exercise } from '../types/gym';
import { DEFAULT_MOTION_OVERRIDES, type MotionOverrideSpec } from '../types/motion';

export interface VariantPreset {
  id: string;
  label: string;
  suffix: string;
  description: string;
  category: 'bench' | 'grip' | 'tempo' | 'equipment' | 'execution' | 'rom';
  equipmentOverride?: EquipmentType;
  apply: (base: MotionOverrideSpec) => MotionOverrideSpec;
  matchesExercise?: (ex: Exercise) => boolean;
  /** Optional strict guard indicating whether the preset makes biomechanical sense on this exercise. */
  isCompatible?: (ex: Exercise) => boolean;
  incompatibleReason?: string;
}

const isPressBenchExercise = (ex: Exercise): boolean =>
  (ex.movementPattern === 'Spinta Orizzontale' || /panca|croci|bench|spinte|pullover|skull/i.test(ex.name)) &&
  !/dip|push[- ]?up|piegamenti|cavi|macchina|chest press|kickback|rematore|bulgarian|step[- ]?up|hip thrust|iperestension|crunch/i.test(
    ex.name
  ) &&
  ex.equipment !== 'Macchina Isotonica' &&
  ex.equipment !== 'Cavi' &&
  ex.equipment !== 'Corpo Libero';

const isFixedMachineExercise = (ex: Exercise): boolean =>
  ex.equipment === 'Macchina Isotonica' ||
  /leg press|leg extension|leg curl|hack squat|calf.*macchina|chest press|shoulder press.*macchina|pec deck|lat machine|pulley/i.test(
    ex.name
  );

const isCoreOrClaspedExercise = (ex: Exercise): boolean =>
  ex.movementPattern === 'Stabilizzazione Core' ||
  /woodchopper|russian twist|pallof|plank|ab wheel|rollout|crunch|sit[- ]?up|leg raise|hollow|dead bug|hyperextension|iperestension|back extension|side bend/i.test(
    ex.name
  );

const isAlreadyUnilateralOrAlternating = (ex: Exercise): boolean =>
  /singol|unilateral|alternat|monopodalic|concentrat|bulgarian|affond|step[- ]?up|kickback|goblet|sumo.*manubr|zercher/i.test(
    ex.name
  );

export const VARIANT_PRESETS: VariantPreset[] = [
  {
    id: 'incline_15',
    label: 'Inclinata 15°',
    suffix: 'Inclinata 15°',
    description: 'Schienale regolato a 15° per enfasi sui fasci clavicolari mantenendo spinta orizzontale.',
    category: 'bench',
    apply: (b) => ({ ...b, benchInclineDeg: 15 }),
    matchesExercise: isPressBenchExercise,
    isCompatible: isPressBenchExercise,
    incompatibleReason: 'Disponibile su esercizi con panca libera regolabile',
  },
  {
    id: 'incline_30',
    label: 'Inclinata 30°',
    suffix: 'Inclinata 30°',
    description: 'Inclinazione classica 30° per grande pettorale superiore e deltoide anteriore.',
    category: 'bench',
    apply: (b) => ({ ...b, benchInclineDeg: 30 }),
    matchesExercise: isPressBenchExercise,
    isCompatible: isPressBenchExercise,
    incompatibleReason: 'Disponibile su esercizi con panca libera regolabile',
  },
  {
    id: 'incline_45',
    label: 'Inclinata 45°',
    suffix: 'Inclinata 45°',
    description: 'Inclinazione elevata 45° con maggiore reclutamento del deltoide anteriore.',
    category: 'bench',
    apply: (b) => ({ ...b, benchInclineDeg: 45 }),
    matchesExercise: isPressBenchExercise,
    isCompatible: isPressBenchExercise,
    incompatibleReason: 'Disponibile su esercizi con panca libera regolabile',
  },
  {
    id: 'close_grip',
    label: 'Presa Stretta',
    suffix: 'Presa Stretta',
    description: 'Riduce la larghezza della presa e adduce i gomiti per aumentare il carico sui tricipiti.',
    category: 'grip',
    apply: (b) => ({
      ...b,
      gripWidthDeltaM: -0.14,
      elbowFlareOffsetDeg: -12,
    }),
    isCompatible: (ex) =>
      !isCoreOrClaspedExercise(ex) &&
      !/singol|unilateral|concentrat/i.test(ex.name),
    incompatibleReason: 'Non applicabile a esercizi core a mani unite o unilaterali',
  },
  {
    id: 'wide_grip',
    label: 'Presa Larga',
    suffix: 'Presa Larga',
    description: 'Amplia la presa per ridurre il braccio di leva sul gomito ed enfatizzare petto o dorsali.',
    category: 'grip',
    apply: (b) => ({
      ...b,
      gripWidthDeltaM: 0.14,
      elbowFlareOffsetDeg: 8,
    }),
    isCompatible: (ex) =>
      !isCoreOrClaspedExercise(ex) &&
      !/singol|unilateral|concentrat/i.test(ex.name),
    incompatibleReason: 'Non applicabile a esercizi core a mani unite o unilaterali',
  },
  {
    id: 'paused_bottom',
    label: 'Con Fermo (Isometria 1.2s)',
    suffix: 'con Fermo',
    description: 'Introduce un fermo isometrico di 1.2s nel punto di massimo allungamento (es. fermo al petto o in buca).',
    category: 'tempo',
    apply: (b) => ({
      ...b,
      tempo: {
        eccentricSec: 2.0,
        bottomPauseSec: 1.2,
        concentricSec: 1.2,
        topPauseSec: 0.2,
      },
    }),
  },
  {
    id: 'slow_eccentric',
    label: 'Eccentrica Lenta (4s)',
    suffix: 'Eccentrica Lenta 4s',
    description: 'Controllo eccentrico di 4 secondi con concentrica esplosiva controllata (tempo 4-0-1-0).',
    category: 'tempo',
    apply: (b) => ({
      ...b,
      tempo: {
        eccentricSec: 4.0,
        bottomPauseSec: 0.2,
        concentricSec: 1.0,
        topPauseSec: 0.2,
      },
    }),
  },
  {
    id: 'dumbbells_swap',
    label: 'Con Manubri',
    suffix: 'con Manubri',
    description: 'Converte la presa da bilanciere a manubri indipendenti con traiettoria libera.',
    category: 'equipment',
    equipmentOverride: 'Manubri',
    apply: (b) => ({
      ...b,
      gripWidthDeltaM: -0.04,
      romScale: 1.06,
    }),
    matchesExercise: (ex) =>
      ex.equipment === 'Bilanciere' || ex.equipment === 'Multipower (Smith)',
    isCompatible: (ex) =>
      ex.equipment !== 'Manubri' &&
      !isFixedMachineExercise(ex) &&
      ex.equipment !== 'Cavi' &&
      !isCoreOrClaspedExercise(ex),
    incompatibleReason: 'Già con manubri o non compatibile con macchine/cavi/core',
  },
  {
    id: 'smith_swap',
    label: 'Al Multipower (Smith)',
    suffix: 'al Multipower',
    description: 'Vincola la traiettoria verticale su guide Multipower per massima stabilità esecutiva.',
    category: 'equipment',
    equipmentOverride: 'Multipower (Smith)',
    apply: (b) => ({
      ...b,
      executionMode: 'bilateral',
    }),
    matchesExercise: (ex) =>
      ex.equipment === 'Bilanciere' || ex.equipment === 'Manubri',
    isCompatible: (ex) =>
      ex.equipment !== 'Multipower (Smith)' &&
      !isFixedMachineExercise(ex) &&
      ex.equipment !== 'Cavi' &&
      ex.equipment !== 'Corpo Libero' &&
      ex.equipment !== 'Kettlebell' &&
      ex.movementPattern !== 'Stabilizzazione Core' &&
      ex.movementPattern !== 'Isolamento Monoarticolare' &&
      !isCoreOrClaspedExercise(ex) &&
      !isAlreadyUnilateralOrAlternating(ex) &&
      !/dip|trazioni|push[- ]?up|croci|preacher|scott|alzate|pullover|skull|french|curl|tricipit|farmer|swing|turkish|goblet|sumo.*manubr/i.test(
        ex.name
      ),
    incompatibleReason: 'Disponibile su esercizi multiarticolari bilaterali (bilanciere/manubri)',
  },
  {
    id: 'alternating',
    label: 'Esecuzione Alternata',
    suffix: 'Alternato',
    description: 'Sfasamento di 180° fra lato destro e sinistro (converte automaticamente il bilanciere in manubri).',
    category: 'execution',
    apply: (b) => ({
      ...b,
      executionMode: 'alternating',
    }),
    isCompatible: (ex) =>
      !isCoreOrClaspedExercise(ex) && !isAlreadyUnilateralOrAlternating(ex),
    incompatibleReason: 'Disponibile su esercizi bilaterali simmetrici',
  },
  {
    id: 'unilateral_right',
    label: 'Unilaterale',
    suffix: 'Unilaterale',
    description: 'Isolamento unilaterale su un solo arto per correggere asimmetrie.',
    category: 'execution',
    apply: (b) => ({
      ...b,
      executionMode: 'unilateral_right',
    }),
    isCompatible: (ex) =>
      !isCoreOrClaspedExercise(ex) && !isAlreadyUnilateralOrAlternating(ex),
    incompatibleReason: 'Disponibile su esercizi bilaterali simmetrici',
  },
  {
    id: 'lengthened_partials',
    label: 'Parziali in Allungamento',
    suffix: 'Parziali Allungamento',
    description: 'Concentra il ROM nella metà inferiore in massimo stiramento meccanico.',
    category: 'rom',
    apply: (b) => ({
      ...b,
      startProgress: 0.3,
      endProgress: 1.0,
    }),
    isCompatible: (ex) => !/affondi camminati|walking lunge/i.test(ex.name),
    incompatibleReason: 'Non applicabile a camminate cicliche a doppio passo',
  },
];

const CURVE_PARAM_BOUNDS: Record<
  keyof NonNullable<MotionOverrideSpec['parameterCurves']>,
  [number, number]
> = {
  torsoLeanOffsetDeg: [-30, 30],
  shoulderAngleOffsetDeg: [-30, 30],
  elbowFlareOffsetDeg: [-30, 30],
  hipHingeOffsetDeg: [-25, 25],
  kneeDepthOffsetM: [-0.18, 0.18],
  lumbarArchOffsetM: [-0.1, 0.1],
  sternumClosureM: [-0.08, 0.16],
  gripWidthDeltaM: [-0.2, 0.24],
  handOffsetX: [-0.22, 0.22],
  handOffsetY: [-0.22, 0.22],
  footStanceDeltaM: [-0.14, 0.2],
  footOffsetX: [-0.18, 0.18],
};

export function buildVariantOverrides(
  preset: VariantPreset,
  baseOverrides: MotionOverrideSpec = DEFAULT_MOTION_OVERRIDES
): MotionOverrideSpec {
  const clonedCurves: NonNullable<MotionOverrideSpec['parameterCurves']> = {};
  if (baseOverrides.parameterCurves) {
    for (const [k, pts] of Object.entries(baseOverrides.parameterCurves)) {
      if (Array.isArray(pts) && pts.length > 0) {
        clonedCurves[k as keyof typeof clonedCurves] = pts.map((pt) => ({ ...pt }));
      }
    }
  }

  const next = preset.apply({
    ...baseOverrides,
    tempo: { ...baseOverrides.tempo },
    keyframes: baseOverrides.keyframes.map((k) => ({ ...k })),
    parameterCurves: clonedCurves,
  });

  // Shift any inherited multi-point curve whose scalar parameter was modified by the preset,
  // so presets like close_grip / wide_grip / dumbbells_swap are never silently shadowed.
  if (next.parameterCurves) {
    const updatedCurves = { ...next.parameterCurves };
    for (const key of Object.keys(CURVE_PARAM_BOUNDS) as Array<keyof typeof CURVE_PARAM_BOUNDS>) {
      const pts = updatedCurves[key];
      if (!pts || pts.length === 0) continue;
      const baseVal = baseOverrides[key] ?? 0;
      const nextVal = next[key] ?? 0;
      const delta = nextVal - baseVal;
      if (Math.abs(delta) > 1e-4) {
        const [minV, maxV] = CURVE_PARAM_BOUNDS[key];
        updatedCurves[key] = pts.map((pt) => ({
          ...pt,
          value: Number(Math.max(minV, Math.min(maxV, pt.value + delta)).toFixed(3)),
        }));
      }
    }
    next.parameterCurves = updatedCurves;
  }

  return next;
}
