import type { Exercise } from '../types/gym';
import {
  DEFAULT_MOTION_OVERRIDES,
  type AnimatableParamKey,
  type CurvePoint,
  type MotionOverrideSpec,
} from '../types/motion';

function c3(prefix: string, v0: number, v50: number, v100: number): CurvePoint[] {
  return [
    { id: `${prefix}_0`, p: 0, value: v0, label: 'Inizio' },
    { id: `${prefix}_50`, p: 0.5, value: v50, label: 'Centrale' },
    { id: `${prefix}_100`, p: 1, value: v100, label: 'Fine' },
  ];
}

function c5(
  prefix: string,
  v0: number,
  v25: number,
  v50: number,
  v75: number,
  v100: number
): CurvePoint[] {
  return [
    { id: `${prefix}_0`, p: 0, value: v0, label: 'Inizio' },
    { id: `${prefix}_25`, p: 0.25, value: v25, label: 'Discesa' },
    { id: `${prefix}_50`, p: 0.5, value: v50, label: 'Centrale' },
    { id: `${prefix}_75`, p: 0.75, value: v75, label: 'Risalita' },
    { id: `${prefix}_100`, p: 1, value: v100, label: 'Fine' },
  ];
}

/**
 * Generates biomechanically calibrated default multi-point curves (3pt / 5pt)
 * for every built-in exercise in the Ferro catalog based on its movement pattern,
 * anatomy, and apparatus constraints.
 */
export function buildDefaultMultiPointCurves(
  ex: Exercise
): Partial<Record<AnimatableParamKey, CurvePoint[]>> {
  const sig = `${ex.id} ${ex.sourcePoseId ?? ''} ${ex.name}`.toLowerCase();
  const pattern = ex.movementPattern;

  // 0) Continuous cardio machines (Stationary Bike / Treadmill) use pure cyclical kinematics with neutral curves
  if (/cyclette|tappeto|treadmill|stationary_bike/.test(sig)) {
    return {
      torsoLeanOffsetDeg: c3('def_tl', 0, 0, 0),
      kneeDepthOffsetM: c3('def_kd', 0, 0, 0),
    };
  }

  // 1) Dynamic spinal flexion core (Crunches, Sit-ups, V-Up)
  if (
    /crunch|sit_up|sit-up|v_up|jackknife/.test(sig) &&
    !/bicycle|bicicletta/.test(sig)
  ) {
    const isCableOrDecline = /cable|cavo|declin/.test(sig);
    const peakSternum = isCableOrDecline ? 0.06 : 0.08;
    const midSternum = isCableOrDecline ? 0.03 : 0.04;
    return {
      sternumClosureM: c5('def_st', 0, midSternum, peakSternum, midSternum, 0),
      lumbarArchOffsetM: c3('def_la', 0, -0.03, 0),
      torsoLeanOffsetDeg: c3('def_tl', 0, 0, 0),
    };
  }

  // 2) Rotational / leg-raise / dynamic braced core
  if (
    /bicycle|bicicletta|leg_raise|knee_raise|toes_to_bar|woodchopper|russian_twist|ab_wheel|mountain|dragon_flag|sollevamento_gambe|addom/.test(
      sig
    )
  ) {
    const isAbWheel = /ab_wheel|ruota/.test(sig);
    return {
      sternumClosureM: isAbWheel
        ? c3('def_st', 0.01, 0.02, 0.01)
        : c3('def_st', 0, 0.04, 0),
      lumbarArchOffsetM: c3('def_la', -0.01, -0.03, -0.01),
      torsoLeanOffsetDeg: c3('def_tl', 0, 0, 0),
    };
  }

  // 3) Isometric / anti-extension / anti-rotation core
  if (
    /plank|dead_bug|bird_dog|pallof|hollow|farmer|carry|valigia|suitcase/.test(sig) ||
    pattern === 'Stabilizzazione Core'
  ) {
    return {
      lumbarArchOffsetM: c3('def_la', -0.02, -0.02, -0.02),
      sternumClosureM: c3('def_st', 0.02, 0.02, 0.02),
      kneeDepthOffsetM: c3('def_kd', 0, 0, 0),
    };
  }

  // 4) Prone / chest-supported / reverse hyperextension (respect pad contact)
  if (/iperestensioni_inversa|lying_leg_curl|leg_curl_sdraiato|preacher|panca_scott/.test(sig)) {
    return {
      lumbarArchOffsetM: c3('def_la', 0, 0.01, 0),
      elbowFlareOffsetDeg: c3('def_ef', 0, 0, 0),
      handOffsetY: c3('def_hy', 0, 0, 0),
    };
  }

  // 5) Bench press / chest press / flyes (horizontal push on bench/machine)
  if (
    /panca|spinte|chest_press|croci|fly|pec_deck|floor_press|pullover_petto/.test(sig) &&
    !/rematore|kickback|crunch|hip_thrust|step_up|squat|curl|tricip|french|estension/.test(sig)
  ) {
    const isFly = /croci|fly|pec_deck/.test(sig);
    const isBenchPress = /panca|spinte|floor_press/.test(sig) && !isFly;
    const isDbPress = isBenchPress && ex.equipment === 'Manubri';
    return {
      lumbarArchOffsetM: c3('def_la', isBenchPress ? 0.03 : 0.02, isBenchPress ? 0.04 : 0.03, isBenchPress ? 0.03 : 0.02),
      sternumClosureM: isFly || isDbPress ? c3('def_st', 0, 0, 0) : c3('def_st', -0.01, -0.03, -0.01),
      elbowFlareOffsetDeg: isFly || isDbPress ? c3('def_ef', 0, 0, 0) : c3('def_ef', 0, -3, 0),
      handOffsetY: c3('def_hy', 0, 0, 0),
    };
  }

  // 6) Bodyweight push (Push-ups, Dips)
  if (/piegamenti|push_up|push-up|dip/.test(sig)) {
    return {
      lumbarArchOffsetM: c3('def_la', -0.01, -0.01, -0.01),
      elbowFlareOffsetDeg: c3('def_ef', 0, -3, 0),
      torsoLeanOffsetDeg: c3('def_tl', 0, 0, 0),
    };
  }

  // 7) Squat, Lunges, Bulgarian, Step-up, Leg Press, Hack Squat
  if (
    /squat|affond|lunge|bulgar|step_up|leg_press|hack|sissy/.test(sig) ||
    pattern === 'Accosciata (Knee-Dominant)'
  ) {
    return {
      lumbarArchOffsetM: c3('def_la', 0.02, 0.03, 0.02),
      torsoLeanOffsetDeg: c3('def_tl', 0, 0, 0),
      kneeDepthOffsetM: c3('def_kd', 0, 0, 0),
    };
  }

  // 8) Hip Hinge (Deadlifts, RDL, Good Morning, Hip Thrust, Glute Bridge, Hyperextension, Swing)
  if (
    /stacco|deadlift|good_morning|hip_thrust|glute_bridge|iperestension|back_ext|swing|pull_through/.test(
      sig
    ) ||
    pattern === "Cerniera d'Anca (Hip Hinge)"
  ) {
    return {
      lumbarArchOffsetM: c3('def_la', 0.02, 0.03, 0.02),
      sternumClosureM: c3('def_st', -0.01, -0.02, -0.01),
      hipHingeOffsetDeg: c3('def_hh', 0, 0, 0),
    };
  }

  // 9) Back pulls (Pull-ups, Lat Pulldown, Rows, Pulley, Pullover, Face Pull, Shrugs)
  if (
    /trazioni|pull_up|chin_up|lat_machine|rematore|row|pulley|pullover|face_pull|scrollate|shrug|t_bar/.test(
      sig
    ) ||
    pattern === 'Tirata Verticale' ||
    pattern === 'Tirata Orizzontale'
  ) {
    return {
      lumbarArchOffsetM: c3('def_la', 0.01, 0.02, 0.01),
      sternumClosureM: c3('def_st', 0, -0.02, 0),
      elbowFlareOffsetDeg: c3('def_ef', 0, 0, 0),
      handOffsetY: c3('def_hy', 0, 0, 0),
    };
  }

  // 10) Shoulders (Overhead Press, Lateral/Front/Rear Raises, Arnold, Upright Row)
  if (
    /military|lento|shoulder_press|arnold|alzate|tirate_al_mento|upright|deltoid|spalle/.test(
      sig
    ) ||
    pattern === 'Spinta Verticale'
  ) {
    return {
      lumbarArchOffsetM: c3('def_la', 0.01, 0.02, 0.01),
      shoulderAngleOffsetDeg: c3('def_sa', 0, 0, 0),
      elbowFlareOffsetDeg: c3('def_ef', 0, 0, 0),
    };
  }

  // 11) Arms (Biceps curls, Triceps extensions/pushdown/kickback/french, Forearms)
  if (
    /curl|pushdown|french|kickback|tricip|estension|polsi|wrist|bicip|hammer|martello/.test(sig)
  ) {
    return {
      lumbarArchOffsetM: c3('def_la', 0.01, 0.01, 0.01),
      elbowFlareOffsetDeg: c3('def_ef', 0, 0, 0),
      handOffsetY: c3('def_hy', 0, 0, 0),
    };
  }

  // 12) Lower-body isolation & general fallback (Leg Extension, Leg Curl, Calves, Glute Kickback/Abduction)
  return {
    lumbarArchOffsetM: c3('def_la', 0.01, 0.01, 0.01),
    kneeDepthOffsetM: c3('def_kd', 0, 0, 0),
    footOffsetX: c3('def_fx', 0, 0, 0),
  };
}

/**
 * Returns a fresh complete default MotionOverrideSpec pre-populated with
 * the exercise's calibrated multi-point curves.
 */
export function getDefaultOverridesForExercise(ex: Exercise): MotionOverrideSpec {
  const curves = buildDefaultMultiPointCurves(ex);
  const clonedCurves: Partial<Record<AnimatableParamKey, CurvePoint[]>> = {};
  for (const [k, pts] of Object.entries(curves)) {
    if (pts) clonedCurves[k as AnimatableParamKey] = pts.map((pt) => ({ ...pt }));
  }
  const patch = ex.defaultOverridePatch;
  if (patch?.torsoLeanOffsetDeg !== undefined) {
    delete clonedCurves.torsoLeanOffsetDeg;
  }
  if (patch?.footOffsetX !== undefined) {
    delete clonedCurves.footOffsetX;
  }
  return {
    ...DEFAULT_MOTION_OVERRIDES,
    ...(patch?.gripWidthDelta !== undefined ? { gripWidthDelta: patch.gripWidthDelta } : {}),
    ...(patch?.torsoLeanOffsetDeg !== undefined
      ? { torsoLeanOffsetDeg: patch.torsoLeanOffsetDeg }
      : {}),
    ...(patch?.footOffsetX !== undefined ? { footOffsetX: patch.footOffsetX } : {}),
    ...(patch?.romScale !== undefined ? { romScale: patch.romScale } : {}),
    tempo: {
      ...DEFAULT_MOTION_OVERRIDES.tempo,
      ...(patch?.tempo ?? {}),
    },
    keyframes: [],
    parameterCurves: clonedCurves,
  };
}
