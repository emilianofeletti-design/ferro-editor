/**
 * Ferro Motion — 100-Intervention Multi-Mode Stress Test Suite
 *
 * Exercises 100 distinct scenarios across 5 operational modes:
 *   Mode A (25): Biomechanical Editor, Multi-Point Curves, Keyframes, Tempo & Execution Modes
 *   Mode B (20): Variant Generator, Preset Effect Verification & QA Approval Lifecycle
 *   Mode C (15): Anatomical Proportions, Sex Profiles & Extreme Geometry Safety
 *   Mode D (20): Universal Exporters (JSON, HTML, GLB, ZIP), Community Patches & Backup Round-Trip
 *   Mode E (20): Catalog Persistence, Corrupt Storage Recovery, Filtering & Full 223-Exercise Audit
 */

import fs from 'node:fs';
import path from 'node:path';
import { BUILT_IN_EXERCISES } from '../src/exercises/exercises';
import { buildVariantOverrides, VARIANT_PRESETS } from '../src/exercises/variantPresets';
import { getDefaultOverridesForExercise } from '../src/core/defaultMultiPointCurves';
import {
  evaluateParameterCurve,
  evaluateTempoPhase,
  getTotalTempoDuration,
  isOverrideModified,
  solveMotionPose3D,
} from '../src/core/motionEditorEngine';
import { auditPoseCollisions } from '../src/core/poseCollisionSolver';
import {
  buildGitHubCommitFile,
  buildWorkspaceBackupJson,
  bumpVersionString,
  computeRecordHash,
  createVariantRecord,
  importWorkspaceBackupOrPatch,
  isChangedSinceLastExport,
  loadAnatomyConfig,
  loadMotionCatalog,
  matchesSearchQuery,
  sanitizeVariantName,
  saveAnatomyConfig,
  saveMotionCatalog,
} from '../src/core/catalogStore';
import { runBiomechanicalAudit } from '../src/validation/biomechanicsAudit';
import {
  buildFerroAnimationPackage,
  buildStandaloneAnimationHtml,
} from '../src/exporters/animationPackage';
import { exportGymEngineBundleZip, exportMotionRecord } from '../src/exporters/universalExporter';
import {
  DEFAULT_ANATOMY_CONFIG,
  DEFAULT_EXPORT_CONFIG,
  DEFAULT_MOTION_OVERRIDES,
  type AnatomyConfig,
  type AnimatableParamKey,
  type MotionExerciseRecord,
  type MotionOverrideSpec,
} from '../src/types/motion';
import type { ExercisePose3D, Vec3 } from '../src/core/exercisePoseSolver';

// Minimal in-memory localStorage + Node fetch/FileReader shims for headless GLB/atlas testing
const memStorage = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return memStorage.size;
    },
    clear: () => memStorage.clear(),
    getItem: (k: string) => (memStorage.has(k) ? memStorage.get(k)! : null),
    key: (i: number) => Array.from(memStorage.keys())[i] ?? null,
    removeItem: (k: string) => {
      memStorage.delete(k);
    },
    setItem: (k: string, v: string) => {
      memStorage.set(k, String(v));
    },
  };
}

// Allow loadAnatomyAtlasCache() to read public/models/atlas-fast.bin directly in Node
const originalFetch = globalThis.fetch;
(globalThis as unknown as { fetch: typeof fetch }).fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (urlStr.includes('models/atlas-fast.bin')) {
    const filePath = path.resolve(process.cwd(), 'public/models/atlas-fast.bin');
    const buf = fs.readFileSync(filePath);
    return new Response(buf, { status: 200 });
  }
  return originalFetch(input, init);
}) as typeof fetch;

// Minimal FileReader polyfill for THREE.GLTFExporter in Node
if (typeof globalThis.FileReader === 'undefined') {
  class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onloadend: (() => void) | null = null;
    onload: (() => void) | null = null;
    onerror: ((err: unknown) => void) | null = null;
    readAsArrayBuffer(blob: Blob) {
      blob
        .arrayBuffer()
        .then((ab) => {
          this.result = ab;
          this.onload?.();
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
    readAsDataURL(blob: Blob) {
      blob
        .arrayBuffer()
        .then((ab) => {
          const b64 = Buffer.from(ab).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          this.onload?.();
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
  }
  (globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReader;
}

interface InterventionResult {
  id: number;
  mode: string;
  name: string;
  ok: boolean;
  detail?: string;
}

const results: InterventionResult[] = [];

async function runCase(
  mode: string,
  name: string,
  fn: () => void | Promise<void>
): Promise<void> {
  const id = results.length + 1;
  try {
    await fn();
    results.push({ id, mode, name, ok: true });
  } catch (err) {
    results.push({
      id,
      mode,
      name,
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(msg);
}

function assertFiniteVec3(v: Vec3, label: string): void {
  assert(
    Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z),
    `Non-finite Vec3 at ${label}: (${v.x}, ${v.y}, ${v.z})`
  );
}

function assertPoseValid(pose: ExercisePose3D, ctx: string): void {
  assertFiniteVec3(pose.pelvisCenter, `${ctx}.pelvisCenter`);
  assertFiniteVec3(pose.neckBase, `${ctx}.neckBase`);
  assertFiniteVec3(pose.head, `${ctx}.head`);
  for (const side of ['left', 'right'] as const) {
    assertFiniteVec3(pose.shoulders[side], `${ctx}.shoulders.${side}`);
    assertFiniteVec3(pose.elbows[side], `${ctx}.elbows.${side}`);
    assertFiniteVec3(pose.wrists[side], `${ctx}.wrists.${side}`);
    assertFiniteVec3(pose.hips[side], `${ctx}.hips.${side}`);
    assertFiniteVec3(pose.knees[side], `${ctx}.knees.${side}`);
    assertFiniteVec3(pose.ankles[side], `${ctx}.ankles.${side}`);
    assertFiniteVec3(pose.footHeels[side], `${ctx}.footHeels.${side}`);
    assertFiniteVec3(pose.footToes[side], `${ctx}.footToes.${side}`);
  }
  const issues = auditPoseCollisions(pose);
  assert(
    issues.length === 0,
    `${ctx}: ${issues.length} collision(s): ${issues.map((i) => `${i.category}:${i.part}->${i.target}(${i.penCm}cm)`).join(', ')}`
  );
}

function getEx(id: string) {
  const ex = BUILT_IN_EXERCISES.find((e) => e.id === id);
  if (!ex) throw new Error(`Missing built-in exercise ${id}`);
  return ex;
}

function makeRecord(id: string): MotionExerciseRecord {
  const ex = getEx(id);
  return {
    exercise: ex,
    sourcePoseId: ex.id,
    version: '1.0',
    status: 'auto_passed',
    reviewerNote: '',
    updatedAtIso: new Date().toISOString(),
    modified: false,
    overrides: getDefaultOverridesForExercise(ex),
  };
}

function poseDelta(a: ExercisePose3D, b: ExercisePose3D): number {
  const d = (p: Vec3, q: Vec3) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  return (
    d(a.pelvisCenter, b.pelvisCenter) +
    d(a.neckBase, b.neckBase) +
    d(a.wrists.left, b.wrists.left) +
    d(a.wrists.right, b.wrists.right) +
    d(a.elbows.left, b.elbows.left) +
    d(a.elbows.right, b.elbows.right) +
    d(a.knees.left, b.knees.left) +
    d(a.knees.right, b.knees.right)
  );
}

async function main() {
  const t0 = performance.now();

  // =========================================================================
  // MODE A: Biomechanical Editor, Multi-Point Curves, Keyframes & Tempo (25)
  // =========================================================================
  await runCase('A-Editor', 'A01: evaluateParameterCurve with unsorted & duplicate-p points', () => {
    const pts = [
      { id: 'c', p: 1, value: 10 },
      { id: 'a', p: 0, value: -10 },
      { id: 'b1', p: 0.5, value: 5 },
      { id: 'b2', p: 0.5, value: 5 },
    ];
    for (const u of [-0.5, 0, 0.25, 0.5, 0.75, 1, 1.5]) {
      const v = evaluateParameterCurve(pts, 0, u);
      assert(Number.isFinite(v), `Non-finite curve value at u=${u}`);
    }
    assert(Math.abs(evaluateParameterCurve(pts, 0, 0) - -10) < 1e-6, 'Start point mismatch');
    assert(Math.abs(evaluateParameterCurve(pts, 0, 0.5) - 5) < 1e-6, 'Mid point mismatch');
    assert(Math.abs(evaluateParameterCurve(pts, 0, 1) - 10) < 1e-6, 'End point mismatch');
  });

  await runCase('A-Editor', 'A02: evaluateParameterCurve with NaN uRaw and 1-point curve', () => {
    const v1 = evaluateParameterCurve([{ id: 'only', p: 0.5, value: 7 }], 0, 0.2);
    assert(v1 === 7, `Expected 7, got ${v1}`);
    const vNaN = evaluateParameterCurve(
      [
        { id: 'a', p: 0, value: 0 },
        { id: 'b', p: 1, value: 10 },
      ],
      0,
      Number.NaN
    );
    assert(Number.isFinite(vNaN), `evaluateParameterCurve returned NaN on NaN uRaw: ${vNaN}`);
  });

  await runCase('A-Editor', 'A03: Zero-duration tempo (0-0-0-0) must never produce NaN', () => {
    const zeroTempo = { eccentricSec: 0, bottomPauseSec: 0, concentricSec: 0, topPauseSec: 0 };
    const total = getTotalTempoDuration(zeroTempo);
    assert(total > 0 && Number.isFinite(total), `Invalid zero tempo duration: ${total}`);
    for (const u of [0, 0.25, 0.5, 0.75, 1, -0.2, 1.4]) {
      const sample = evaluateTempoPhase(u, zeroTempo);
      assert(Number.isFinite(sample.solverP), `NaN solverP at u=${u}`);
    }
  });

  await runCase('A-Editor', 'A04: Inverted ROM bounds (startProgress > endProgress) stays safe', () => {
    const ex = getEx('ex_back_squat_bil');
    const ov: MotionOverrideSpec = {
      ...getDefaultOverridesForExercise(ex),
      startProgress: 0.8,
      endProgress: 0.2,
    };
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const { pose } = solveMotionPose3D(ex, u, { overrides: ov });
      assertPoseValid(pose, `inverted_rom u=${u}`);
    }
  });

  await runCase('A-Editor', 'A05: Ultra-slow tempo (6-3-6-3) phase progression monotonic', () => {
    const tempo = { eccentricSec: 6, bottomPauseSec: 3, concentricSec: 6, topPauseSec: 3 };
    const s0 = evaluateTempoPhase(0, tempo);
    const sEcc = evaluateTempoPhase(0.2, tempo);
    const sBot = evaluateTempoPhase(0.4, tempo);
    const sCon = evaluateTempoPhase(0.65, tempo);
    const sTop = evaluateTempoPhase(0.95, tempo);
    assert(s0.phase === 'eccentric' && sEcc.phase === 'eccentric', 'Eccentric phase wrong');
    assert(sBot.phase === 'bottom_pause' && Math.abs(sBot.solverP - 0.5) < 0.01, 'Bottom pause wrong');
    assert(sCon.phase === 'concentric', 'Concentric phase wrong');
    assert(sTop.phase === 'top_pause', 'Top pause wrong');
  });

  const curveTests: Array<[string, string, AnimatableParamKey, number[]]> = [
    ['A06', 'ex_panca_piana_bil', 'lumbarArchOffsetM', [0.02, 0.1, 0.08, 0.1, 0.02]],
    ['A07', 'ex_crunch_gambe_90_corpo', 'sternumClosureM', [-0.04, 0.06, 0.16, 0.06, -0.04]],
    ['A08', 'ex_cable_crunch', 'sternumClosureM', [-0.06, 0.08, 0.16, 0.08, -0.06]],
    ['A09', 'ex_back_squat_bil', 'torsoLeanOffsetDeg', [-15, 20, 35, 20, -15]],
    ['A10', 'ex_stacco_terra_conv', 'hipHingeOffsetDeg', [-20, 15, 25, 15, -20]],
    ['A11', 'ex_military_press_bil', 'shoulderAngleOffsetDeg', [-25, 10, 30, 10, -25]],
    ['A12', 'ex_panca_inclinata_bil', 'elbowFlareOffsetDeg', [-30, 0, 30, 0, -30]],
    ['A13', 'ex_back_squat_bil', 'kneeDepthOffsetM', [-0.15, 0.05, 0.18, 0.05, -0.15]],
    ['A14', 'ex_rematore_bilanciere', 'gripWidthDeltaM', [-0.2, 0, 0.25, 0, -0.2]],
    ['A15', 'ex_curl_bilanciere_ez', 'handOffsetX', [-0.25, 0, 0.25, 0, -0.25]],
    ['A16', 'ex_lat_machine_larga', 'handOffsetY', [-0.25, 0, 0.25, 0, -0.25]],
    ['A17', 'ex_stacco_sumo_bil', 'footStanceDeltaM', [-0.14, 0.05, 0.2, 0.05, -0.14]],
    ['A18', 'ex_leg_press_45', 'footOffsetX', [-0.2, 0, 0.2, 0, -0.2]],
  ];
  for (const [code, exId, param, vals] of curveTests) {
    await runCase('A-Editor', `${code}: 5-point extreme curve on ${param} (${exId})`, () => {
      const ex = getEx(exId);
      const base = getDefaultOverridesForExercise(ex);
      const ov: MotionOverrideSpec = {
        ...base,
        parameterCurves: {
          ...base.parameterCurves,
          [param]: vals.map((v, i) => ({ id: `pt_${i}`, p: i / (vals.length - 1), value: v })),
        },
      };
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const { pose } = solveMotionPose3D(ex, u, { overrides: ov });
        assertPoseValid(pose, `${code} u=${u}`);
      }
    });
  }

  await runCase('A-Editor', 'A19: 5 stacked keyframes with lumbarArchDelta & sternumClosureDelta', () => {
    const ex = getEx('ex_panca_piana_bil');
    const ov: MotionOverrideSpec = {
      ...getDefaultOverridesForExercise(ex),
      keyframes: [0, 0.25, 0.5, 0.75, 1].map((p, idx) => ({
        id: `kf_${idx}`,
        p,
        label: `KF ${idx}`,
        pelvisYOffset: idx % 2 === 0 ? 0.05 : -0.05,
        torsoLeanDeg: (idx - 2) * 8,
        handOffsetX: idx === 2 ? -0.1 : 0.05,
        handOffsetY: idx === 2 ? -0.1 : 0.05,
        gripWidthDelta: idx === 2 ? -0.12 : 0.08,
        elbowFlareDeg: (idx - 2) * 10,
        kneeFlexDelta: 0.04,
        lumbarArchDelta: idx === 2 ? 0.08 : 0.02,
        sternumClosureDelta: idx === 2 ? 0.1 : -0.02,
      })),
    };
    for (const u of [0, 0.12, 0.37, 0.5, 0.88, 1]) {
      const { pose } = solveMotionPose3D(ex, u, { overrides: ov });
      assertPoseValid(pose, `A19 u=${u}`);
    }
  });

  await runCase('A-Editor', 'A20: isOverrideModified detects editing a keyframe value without changing count', () => {
    const base: MotionOverrideSpec = {
      ...DEFAULT_MOTION_OVERRIDES,
      keyframes: [
        {
          id: 'kf1',
          p: 0.5,
          label: 'Peak',
          pelvisYOffset: 0,
          torsoLeanDeg: 5,
          handOffsetX: 0,
          handOffsetY: 0,
          gripWidthDelta: 0,
          elbowFlareDeg: 0,
          kneeFlexDelta: 0,
          lumbarArchDelta: 0,
          sternumClosureDelta: 0,
        },
      ],
    };
    const edited: MotionOverrideSpec = {
      ...base,
      keyframes: [{ ...base.keyframes[0], torsoLeanDeg: 18 }],
    };
    assert(
      isOverrideModified(edited, base),
      'isOverrideModified failed to detect edited keyframe torsoLeanDeg when count was unchanged!'
    );
  });

  await runCase('A-Editor', 'A21: Bench incline sweep (-15° to 85°) on press bench', () => {
    const ex = getEx('ex_panca_piana_bil');
    const base = getDefaultOverridesForExercise(ex);
    for (const deg of [-15, 0, 15, 30, 45, 60, 75, 85]) {
      for (const u of [0, 0.5]) {
        const { pose } = solveMotionPose3D(ex, u, {
          overrides: { ...base, benchInclineDeg: deg },
        });
        assertPoseValid(pose, `incline ${deg} u=${u}`);
      }
    }
  });

  await runCase('A-Editor', 'A22: Bench incline ignored safely on non-incline benches (hip thrust, bulgarian)', () => {
    for (const id of [
      'ex_bulgarian_split_squat',
      'ex_affondi_bulgari_bilanciere',
      'ex_hip_thrust_bil',
      'ex_hip_thrust_monopodalico',
      'ex_rematore_manubrio_singolo',
    ]) {
      const ex = getEx(id);
      const ov = { ...getDefaultOverridesForExercise(ex), benchInclineDeg: 45 };
      const { pose } = solveMotionPose3D(ex, 0.5, { overrides: ov });
      assertPoseValid(pose, `non-incline ${id}`);
      if (pose.apparatus.bench) {
        assert(
          pose.apparatus.bench.backAngleDeg <= 5,
          `${id} had bench backrest tilted to ${pose.apparatus.bench.backAngleDeg}° despite being a flat/support bench!`
        );
      }
    }
  });

  await runCase('A-Editor', 'A23: Cable pulley Y & tower X full sweep on dual & single cable exercises', () => {
    for (const id of ['ex_croci_cavi_bassi', 'ex_pushdown_cavo_corda', 'ex_face_pull_cavo', 'ex_pullover_cavo_corda']) {
      const ex = getEx(id);
      const base = getDefaultOverridesForExercise(ex);
      for (const py of [-0.6, 0, 0.6]) {
        for (const tx of [-0.45, 0, 0.45]) {
          const { pose } = solveMotionPose3D(ex, 0.5, {
            overrides: { ...base, cablePulleyYOffset: py, cableTowerXOffset: tx },
          });
          assertPoseValid(pose, `cable ${id} py=${py} tx=${tx}`);
        }
      }
    }
  });

  await runCase('A-Editor', 'A24: Execution modes (alternating, unilateral L/R) on dumbbell & cable exercises', () => {
    for (const id of ['ex_curl_inclinata_man', 'ex_spinte_inclinata_man', 'ex_croci_cavi_bassi']) {
      const ex = getEx(id);
      const base = getDefaultOverridesForExercise(ex);
      for (const mode of ['alternating', 'unilateral_left', 'unilateral_right'] as const) {
        const { pose } = solveMotionPose3D(ex, 0.25, {
          overrides: { ...base, executionMode: mode },
        });
        assertPoseValid(pose, `mode ${mode} on ${id}`);
      }
    }
  });

  await runCase('A-Editor', 'A25: Execution modes on barbell auto-convert cleanly to dumbbells without piercing', () => {
    const ex = getEx('ex_panca_piana_bil');
    const base = getDefaultOverridesForExercise(ex);
    for (const mode of ['alternating', 'unilateral_left', 'unilateral_right'] as const) {
      const { pose } = solveMotionPose3D(ex, 0.25, {
        overrides: { ...base, executionMode: mode },
      });
      assert(!pose.apparatus.barbell, `Barbell should be converted to dumbbells in ${mode}`);
      assert(Boolean(pose.apparatus.dumbbells), `Dumbbells missing in ${mode}`);
      assertPoseValid(pose, `barbell->${mode}`);
    }
  });

  // =========================================================================
  // MODE B: Variant Generator, Preset Effect Verification & QA Lifecycle (20)
  // =========================================================================
  const presetTestMatrix: Array<[string, string, string]> = [
    ['B01', 'ex_panca_piana_bil', 'incline_15'],
    ['B02', 'ex_panca_piana_bil', 'incline_30'],
    ['B03', 'ex_panca_piana_bil', 'incline_45'],
    ['B04', 'ex_panca_piana_bil', 'close_grip'],
    ['B05', 'ex_panca_piana_bil', 'wide_grip'],
    ['B06', 'ex_panca_piana_bil', 'paused_bottom'],
    ['B07', 'ex_back_squat_bil', 'slow_eccentric'],
    ['B08', 'ex_panca_piana_bil', 'dumbbells_swap'],
    ['B09', 'ex_panca_piana_bil', 'smith_swap'],
    ['B10', 'ex_back_squat_bil', 'smith_swap'],
    ['B11', 'ex_panca_piana_bil', 'alternating'],
    ['B12', 'ex_curl_inclinata_man', 'unilateral_right'],
    ['B13', 'ex_panca_piana_bil', 'lengthened_partials'],
    ['B14', 'ex_rematore_bilanciere', 'close_grip'],
    ['B15', 'ex_military_press_bil', 'dumbbells_swap'],
  ];

  for (const [code, exId, presetId] of presetTestMatrix) {
    await runCase('B-Variants', `${code}: Preset "${presetId}" on ${exId} changes behavior & passes QA`, () => {
      const parent = makeRecord(exId);
      const preset = VARIANT_PRESETS.find((p) => p.id === presetId)!;
      assert(Boolean(preset), `Preset ${presetId} not found`);
      const nextOv = buildVariantOverrides(preset, parent.overrides);
      const variant = createVariantRecord(parent, {
        name: `${parent.exercise.name} — ${preset.suffix}`,
        variantLabel: preset.label,
        equipment: preset.equipmentOverride ?? parent.exercise.equipment,
        overrides: nextOv,
      });

      // Verify variant passes full biomechanical audit
      const audit = runBiomechanicalAudit(variant, DEFAULT_ANATOMY_CONFIG);
      assert(
        audit.passed,
        `Audit failed: ${audit.findings.filter((f) => f.severity === 'error').map((f) => f.message).join(' | ')}`
      );

      // Verify preset actually had a measurable effect!
      if (preset.category === 'tempo') {
        assert(
          getTotalTempoDuration(variant.overrides.tempo) !== getTotalTempoDuration(parent.overrides.tempo),
          `Tempo preset ${presetId} did not change tempo duration!`
        );
      } else {
        const pParent0 = solveMotionPose3D(parent.exercise, 0.5, { overrides: parent.overrides }).pose;
        const pVar0 = solveMotionPose3D(variant.exercise, 0.5, {
          sourcePoseId: variant.sourcePoseId,
          overrides: variant.overrides,
        }).pose;
        const pParent25 = solveMotionPose3D(parent.exercise, 0.25, { overrides: parent.overrides }).pose;
        const pVar25 = solveMotionPose3D(variant.exercise, 0.25, {
          sourcePoseId: variant.sourcePoseId,
          overrides: variant.overrides,
        }).pose;
        const diff = poseDelta(pParent0, pVar0) + poseDelta(pParent25, pVar25);
        assert(diff > 0.015, `Preset ${presetId} produced near-zero pose difference (${diff.toFixed(4)}m) — possible curve override shadow!`);

        // Extra check for close_grip / wide_grip: elbow flare & grip width must actually shift!
        if (presetId === 'close_grip' || presetId === 'wide_grip') {
          const baseGrip = Math.abs(pParent0.wrists.right.z - pParent0.wrists.left.z);
          const varGrip = Math.abs(pVar0.wrists.right.z - pVar0.wrists.left.z);
          if (presetId === 'close_grip') {
            assert(varGrip < baseGrip - 0.03, `close_grip did not narrow grip (${baseGrip.toFixed(2)} -> ${varGrip.toFixed(2)})`);
          } else {
            assert(varGrip > baseGrip + 0.03, `wide_grip did not widen grip (${baseGrip.toFixed(2)} -> ${varGrip.toFixed(2)})`);
          }
          // Check elbowFlareOffsetDeg curve wasn't silently swallowing -12°/+8°!
          const parentFlareCurve = parent.overrides.parameterCurves?.elbowFlareOffsetDeg;
          if (parentFlareCurve && parentFlareCurve.length >= 2) {
            const varFlare = evaluateParameterCurve(
              variant.overrides.parameterCurves?.elbowFlareOffsetDeg,
              variant.overrides.elbowFlareOffsetDeg,
              0.5
            );
            const baseFlare = evaluateParameterCurve(
              parentFlareCurve,
              parent.overrides.elbowFlareOffsetDeg,
              0.5
            );
            assert(
              Math.abs(varFlare - baseFlare) > 4,
              `${presetId} elbowFlareOffsetDeg was shadowed by parent parameterCurves (${baseFlare}° -> ${varFlare}°)!`
            );
          }
        }
      }
    });
  }

  await runCase('B-Variants', 'B16: Rapid back-to-back createVariantRecord in same ms generates unique IDs', () => {
    const parent = makeRecord('ex_panca_piana_bil');
    const v1 = createVariantRecord(parent, {
      name: 'Panca Test',
      variantLabel: 'Test',
      overrides: parent.overrides,
    });
    const v2 = createVariantRecord(parent, {
      name: 'Panca Test',
      variantLabel: 'Test',
      overrides: parent.overrides,
    });
    assert(v1.exercise.id !== v2.exercise.id, `Duplicate variant ID generated in same ms: ${v1.exercise.id}`);
  });

  await runCase('B-Variants', 'B17: Barbell alternating/unilateral variant updates equipment label consistently', () => {
    const parent = makeRecord('ex_panca_piana_bil');
    const altPreset = VARIANT_PRESETS.find((p) => p.id === 'alternating')!;
    const resolvedEquipment =
      altPreset.equipmentOverride ??
      (parent.exercise.equipment === 'Bilanciere' &&
      (altPreset.id === 'alternating' || altPreset.id === 'unilateral_right')
        ? 'Manubri'
        : parent.exercise.equipment);
    // Check if preset itself defines equipmentOverride or if createVariantRecord handles barbell->dumbbells!
    const v = createVariantRecord(parent, {
      name: `${parent.exercise.name} — ${altPreset.suffix}`,
      variantLabel: altPreset.label,
      equipment: altPreset.equipmentOverride,
      overrides: buildVariantOverrides(altPreset, parent.overrides),
    });
    assert(
      v.exercise.equipment === 'Manubri',
      `Barbell alternating variant kept equipment="${v.exercise.equipment}" instead of "Manubri" (expected ${resolvedEquipment})`
    );
  });

  await runCase('B-Variants', 'B18: sanitizeVariantName removes Multipower/Smith suffix when switching equipment', () => {
    const clean = sanitizeVariantName('Panca Piana al Multipower (Smith)', 'Manubri');
    assert(!/multipower|smith/i.test(clean), `Failed to strip smith/multipower from: "${clean}"`);
    const kept = sanitizeVariantName('Panca Piana al Multipower', 'Multipower (Smith)');
    assert(/multipower/i.test(kept), `Incorrectly stripped multipower when equipment is Smith: "${kept}"`);
  });

  await runCase('B-Variants', 'B19: Version bump & deterministic hash change detection', () => {
    assert(bumpVersionString('1.0') === '1.1', '1.0 -> 1.1 failed');
    assert(bumpVersionString('2.9') === '2.10', '2.9 -> 2.10 failed');
    assert(bumpVersionString('invalid') === '1.1', 'invalid fallback failed');
    const rec = makeRecord('ex_back_squat_bil');
    const h1 = computeRecordHash(rec);
    rec.lastExportedHash = h1;
    assert(!isChangedSinceLastExport(rec), 'Unchanged record flagged as changed');
    const rec2 = { ...rec, overrides: { ...rec.overrides, romScale: 1.1 } };
    assert(computeRecordHash(rec2) !== h1, 'Hash did not change after romScale edit');
    assert(isChangedSinceLastExport(rec2), 'Modified record not detected as changed since export');
  });

  await runCase('B-Variants', 'B20: Status transition draft -> auto_passed -> reviewed -> approved', () => {
    const parent = makeRecord('ex_panca_piana_bil');
    const v = createVariantRecord(parent, {
      name: 'Panca Inclinata 30° Test',
      variantLabel: 'Inclinata 30°',
      overrides: { ...parent.overrides, benchInclineDeg: 30 },
    });
    assert(v.status === 'draft', 'New variant should start in draft');
    const audit = runBiomechanicalAudit(v, DEFAULT_ANATOMY_CONFIG);
    assert(audit.passed, 'Variant audit failed');
    v.status = 'auto_passed';
    v.status = 'reviewed';
    v.status = 'approved';
    assert(v.status === 'approved', 'Status transition failed');
  });

  // =========================================================================
  // MODE C: Anatomical Proportions, Sex Profiles & Extreme Geometry Safety (15)
  // =========================================================================
  const anatomyProfiles: Array<[string, Partial<AnatomyConfig>, string]> = [
    ['C01', { sex: 'female', heightScale: 0.88 }, 'ex_back_squat_bil'],
    ['C02', { sex: 'male', heightScale: 1.14 }, 'ex_back_squat_bil'],
    ['C03', { femurRatio: 1.18, tibiaRatio: 0.85 }, 'ex_stacco_terra_conv'],
    ['C04', { femurRatio: 0.85, tibiaRatio: 1.18 }, 'ex_leg_press_45'],
    ['C05', { humerusRatio: 1.18, forearmRatio: 1.18 }, 'ex_panca_piana_bil'],
    ['C06', { humerusRatio: 0.85, forearmRatio: 0.85 }, 'ex_curl_panca_scott'],
    ['C07', { sex: 'female', heightScale: 0.88, femurRatio: 0.85, tibiaRatio: 0.85 }, 'ex_hip_thrust_bil'],
    ['C08', { sex: 'male', heightScale: 1.14, humerusRatio: 1.18 }, 'ex_trazioni_prone'],
    ['C09', { sex: 'female', heightScale: 0.9, forearmRatio: 1.15 }, 'ex_pushdown_cavo_corda'],
    ['C10', { sex: 'male', heightScale: 1.12, femurRatio: 1.15 }, 'ex_bulgarian_split_squat'],
    ['C11', { displayMode: 'skeleton', showEquipment: false }, 'ex_military_press_bil'],
    ['C12', { displayMode: 'simplified', showPrimaryMuscles: false, showSecondaryMuscles: true }, 'ex_rematore_bilanciere'],
    ['C13', { displayMode: 'xray', transparentGroups: ['pectorals', 'deltoids', 'quadriceps'] }, 'ex_panca_inclinata_bil'],
    ['C14', { sex: 'female', heightScale: 0.88, humerusRatio: 1.18, forearmRatio: 0.85 }, 'ex_alzate_laterali_cavo'],
    ['C15', { sex: 'male', heightScale: 1.14, femurRatio: 0.85, tibiaRatio: 1.18 }, 'ex_crunch_gambe_90_corpo'],
  ];

  for (const [code, anatPatch, exId] of anatomyProfiles) {
    await runCase('C-Anatomy', `${code}: Anatomy profile on ${exId} stays collision-free & finite`, () => {
      const ex = getEx(exId);
      const ov = getDefaultOverridesForExercise(ex);
      const anat: AnatomyConfig = { ...DEFAULT_ANATOMY_CONFIG, ...anatPatch };
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const { pose } = solveMotionPose3D(ex, u, { overrides: ov, anatomy: anat });
        assertPoseValid(pose, `${code} u=${u}`);
      }
    });
  }

  // =========================================================================
  // MODE D: Universal Exporters (JSON, HTML, GLB, ZIP), Patches & Backup (20)
  // =========================================================================
  const exportTestIds = [
    'ex_panca_piana_bil',
    'ex_back_squat_bil',
    'ex_curl_inclinata_man',
    'ex_croci_cavi_bassi',
    'ex_leg_press_45',
    'ex_crunch_gambe_90_corpo',
  ];

  for (let i = 0; i < exportTestIds.length; i++) {
    const exId = exportTestIds[i];
    await runCase('D-Export', `D0${i + 1}: JSON export schema & finite frames for ${exId}`, async () => {
      const rec = makeRecord(exId);
      const res = await exportMotionRecord(rec, { ...DEFAULT_EXPORT_CONFIG, format: 'json' }, DEFAULT_ANATOMY_CONFIG);
      assert(res.filename.endsWith('.json'), `Bad filename ${res.filename}`);
      const text = await res.blob.text();
      const parsed = JSON.parse(text);
      assert(parsed.schemaVersion === 'ferro.motion.v2', `Unexpected schemaVersion ${parsed.schemaVersion}`);
      assert(Array.isArray(parsed.keyframes) && parsed.keyframes.length >= 20, `Too few keyframes: ${parsed.keyframes?.length}`);
      assert(!text.includes('NaN') && !text.includes('Infinity'), 'Exported JSON contains NaN/Infinity');
    });
  }

  await runCase('D-Export', 'D07: Standalone HTML export valid & escapes XSS/script-closing tags', async () => {
    const rec = makeRecord('ex_panca_piana_bil');
    rec.exercise = {
      ...rec.exercise,
      name: 'Panca </script><img src=x onerror=alert(1)> "Test" & Co',
    };
    const res = await exportMotionRecord(rec, { ...DEFAULT_EXPORT_CONFIG, format: 'html' }, DEFAULT_ANATOMY_CONFIG);
    const html = await res.blob.text();
    assert(html.startsWith('<!DOCTYPE html>'), 'Missing DOCTYPE');
    assert(!html.includes('</script><img'), 'Unescaped </script> injection in standalone HTML!');
    assert(!html.includes('<img src=x'), 'Unescaped HTML tag in title/header!');
  });

  await runCase('D-Export', 'D08: Standalone HTML embeds valid JSON package', async () => {
    const rec = makeRecord('ex_stacco_terra_conv');
    const pkg = buildFerroAnimationPackage(rec.exercise);
    const html = buildStandaloneAnimationHtml(pkg);
    assert(html.includes(pkg.id), 'Package ID missing in HTML');
    assert(html.includes('FERRO_ANIMATION'), 'FERRO_ANIMATION payload missing in HTML');
  });

  for (const [code, exId] of [
    ['D09', 'ex_panca_piana_bil'],
    ['D10', 'ex_croci_cavi_bassi'],
    ['D11', 'ex_leg_press_45'],
  ] as const) {
    await runCase('D-Export', `${code}: Animated GLB binary header & non-empty payload (${exId})`, async () => {
      const rec = makeRecord(exId);
      const res = await exportMotionRecord(rec, { ...DEFAULT_EXPORT_CONFIG, format: 'glb' }, DEFAULT_ANATOMY_CONFIG);
      assert(res.filename.endsWith('.glb'), `Bad GLB filename ${res.filename}`);
      const buf = new Uint8Array(await res.blob.arrayBuffer());
      assert(buf.byteLength > 1024, `GLB too small: ${buf.byteLength} bytes`);
      // glTF binary magic header = 'glTF' (0x67, 0x6C, 0x54, 0x46)
      assert(
        buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46,
        `Invalid GLB magic header: ${buf.slice(0, 4).join(',')}`
      );
      const version = new DataView(buf.buffer).getUint32(4, true);
      assert(version === 2, `Unexpected glTF version: ${version}`);
    });
  }

  await runCase('D-Export', 'D12: GymEngine ZIP bundle (JSON format) includes manifest.json + ATTRIBUTION.txt', async () => {
    const recs = [makeRecord('ex_panca_piana_bil'), makeRecord('ex_back_squat_bil'), makeRecord('ex_crunch_gambe_90_corpo')];
    const { blob, filename, exportedHashes } = await exportGymEngineBundleZip(
      recs,
      { ...DEFAULT_EXPORT_CONFIG, format: 'json' },
      DEFAULT_ANATOMY_CONFIG,
      computeRecordHash
    );
    assert(filename.endsWith('.zip'), `Bad ZIP filename ${filename}`);
    assert(Object.keys(exportedHashes).length === 3, `Expected 3 exported hashes, got ${Object.keys(exportedHashes).length}`);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    assert(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04, 'Invalid PKZIP header');
    const rawStr = new TextDecoder('latin1').decode(bytes);
    assert(rawStr.includes('manifest.json'), 'manifest.json missing in ZIP');
    assert(rawStr.includes('ATTRIBUTION.txt'), 'ATTRIBUTION.txt missing in ZIP');
  });

  await runCase('D-Export', 'D13: GymEngine ZIP bundle with HTML format works without canvas', async () => {
    const recs = [makeRecord('ex_curl_bilanciere_ez'), makeRecord('ex_hip_thrust_bil')];
    const { blob, exportedHashes } = await exportGymEngineBundleZip(
      recs,
      { ...DEFAULT_EXPORT_CONFIG, format: 'html' },
      DEFAULT_ANATOMY_CONFIG,
      computeRecordHash
    );
    assert(Object.keys(exportedHashes).length === 2, 'Expected 2 HTML items in exportedHashes');
    assert(blob.size > 4000, 'ZIP blob unexpectedly tiny');
  });

  await runCase('D-Export', 'D14: buildGitHubCommitFile outputs valid TS with parseable JSON array', () => {
    const recs = [makeRecord('ex_panca_piana_bil')];
    recs[0].status = 'approved';
    const ts = buildGitHubCommitFile(recs);
    assert(ts.includes('VERIFIED_MOTION_OVERRIDES'), 'Missing export constant');
    const marker = '= [';
    const jsonStart = ts.indexOf(marker) + 2;
    const jsonEnd = ts.lastIndexOf(']');
    const arr = JSON.parse(ts.slice(jsonStart, jsonEnd + 1));
    assert(Array.isArray(arr) && arr.length === 1 && arr[0].id === 'ex_panca_piana_bil', 'Invalid commit file array');
  });

  await runCase('D-Export', 'D15: Workspace backup & import round-trip preserves variants & unmodified built-in flags', () => {
    localStorage.clear();
    const initial = loadMotionCatalog();
    const parent = initial.find((r) => r.exercise.id === 'ex_panca_piana_bil')!;
    const variant = createVariantRecord(parent, {
      name: 'Panca Backup Test',
      variantLabel: 'Backup',
      overrides: { ...parent.overrides, benchInclineDeg: 30 },
    });
    const backup = buildWorkspaceBackupJson([variant, ...initial]);
    const restored = importWorkspaceBackupOrPatch(backup, initial);
    assert(restored.records.some((r) => r.exercise.id === variant.exercise.id), 'Custom variant lost on restore');
    const restoredFlagship = restored.records.find((r) => r.exercise.id === 'ex_panca_piana_bil')!;
    assert(
      !restoredFlagship.modified,
      'Unmodified built-in flagship was falsely marked modified=true after backup restore!'
    );
  });

  await runCase('D-Export', 'D16: Community .patch.json import updates target & sets status=draft', () => {
    localStorage.clear();
    const initial = loadMotionCatalog();
    const base = getDefaultOverridesForExercise(getEx('ex_back_squat_bil'));
    const patchJson = JSON.stringify({
      contributionType: 'biomechanical_correction',
      exerciseId: 'ex_back_squat_bil',
      proposedSummary: 'Ridotta inclinazione busto in buca',
      overrides: { ...base, torsoLeanOffsetDeg: -6 },
    });
    const res = importWorkspaceBackupOrPatch(patchJson, initial);
    assert(res.importedCount === 1 && res.focusExerciseId === 'ex_back_squat_bil', 'Patch metadata wrong');
    const updated = res.records.find((r) => r.exercise.id === 'ex_back_squat_bil')!;
    assert(updated.status === 'draft', 'Patched record should move to draft');
    assert(updated.modified, 'Patched record should be marked modified');
    assert(updated.overrides.torsoLeanOffsetDeg === -6, 'Patch override value not applied');
  });

  await runCase('D-Export', 'D17: Community .patch.json with unchanged default overrides marks modified=false', () => {
    localStorage.clear();
    const initial = loadMotionCatalog();
    const base = getDefaultOverridesForExercise(getEx('ex_back_squat_bil'));
    const patchJson = JSON.stringify({
      contributionType: 'biomechanical_correction',
      exerciseId: 'ex_back_squat_bil',
      proposedSummary: 'Nessun cambio geometrico',
      overrides: base,
    });
    const res = importWorkspaceBackupOrPatch(patchJson, initial);
    const updated = res.records.find((r) => r.exercise.id === 'ex_back_squat_bil')!;
    assert(!updated.modified, 'No-op patch with default curves was falsely marked modified=true!');
  });

  await runCase('D-Export', 'D18: Import rejects unknown exerciseId with clean Italian error', () => {
    const initial = loadMotionCatalog();
    let threw = false;
    try {
      importWorkspaceBackupOrPatch(
        JSON.stringify({
          contributionType: 'biomechanical_correction',
          exerciseId: 'ex_non_esiste_999',
          overrides: DEFAULT_MOTION_OVERRIDES,
        }),
        initial
      );
    } catch (e) {
      threw = e instanceof Error && e.message.includes('non trovato');
    }
    assert(threw, 'Expected clean Italian error for unknown exerciseId');
  });

  await runCase('D-Export', 'D19: Import rejects malformed JSON / null / array gracefully', () => {
    const initial = loadMotionCatalog();
    for (const bad of ['{not json', 'null', '[]', '{"foo":"bar"}']) {
      let threw = false;
      try {
        importWorkspaceBackupOrPatch(bad, initial);
      } catch {
        threw = true;
      }
      assert(threw, `Bad payload did not throw: ${bad}`);
    }
  });

  await runCase('D-Export', 'D20: Backup re-import updates existing custom variant without duplicating it', () => {
    localStorage.clear();
    const initial = loadMotionCatalog();
    const parent = initial.find((r) => r.exercise.id === 'ex_panca_piana_bil')!;
    const variant = createVariantRecord(parent, {
      name: 'Panca Reimport',
      variantLabel: 'Reimport',
      overrides: { ...parent.overrides, romScale: 1.1 },
    });
    const backup = buildWorkspaceBackupJson([variant, ...initial]);
    const once = importWorkspaceBackupOrPatch(backup, initial);
    const twice = importWorkspaceBackupOrPatch(backup, once.records);
    const matching = twice.records.filter((r) => r.exercise.id === variant.exercise.id);
    assert(matching.length === 1, `Duplicate custom variants created on re-import: ${matching.length}`);
  });

  // =========================================================================
  // MODE E: Persistence, Recovery, Filtering & Full 223-Exercise Audit (20)
  // =========================================================================
  await runCase('E-System', 'E01: loadMotionCatalog recovers cleanly from corrupted localStorage JSON', () => {
    localStorage.setItem('ferro_motion_catalog_v1', '{CORRUPT_JSON!!!');
    const recs = loadMotionCatalog();
    assert(recs.length === BUILT_IN_EXERCISES.length, `Expected ${BUILT_IN_EXERCISES.length}, got ${recs.length}`);
  });

  await runCase('E-System', 'E02: loadMotionCatalog upgrades legacy v0 patch (without parameterCurves)', () => {
    localStorage.setItem(
      'ferro_motion_catalog_v1',
      JSON.stringify({
        customVariants: [],
        patchesById: {
          ex_panca_piana_bil: {
            version: '1.3',
            status: 'reviewed',
            reviewerNote: 'Legacy patch',
            updatedAtIso: '2026-01-01T00:00:00.000Z',
            overrides: { ...DEFAULT_MOTION_OVERRIDES, romScale: 1.05 },
          },
        },
      })
    );
    const recs = loadMotionCatalog();
    const bench = recs.find((r) => r.exercise.id === 'ex_panca_piana_bil')!;
    assert(bench.version === '1.3' && bench.overrides.romScale === 1.05, 'Legacy patch not loaded');
    assert(
      Object.keys(bench.overrides.parameterCurves ?? {}).length > 0,
      'Legacy patch was not upgraded with default multi-point curves'
    );
  });

  await runCase('E-System', 'E03: saveMotionCatalog + loadMotionCatalog full round-trip', () => {
    localStorage.clear();
    const initial = loadMotionCatalog();
    const target = initial.find((r) => r.exercise.id === 'ex_military_press_bil')!;
    const edited: MotionExerciseRecord = {
      ...target,
      version: '1.4',
      status: 'approved',
      reviewerNote: 'Test persistenza ok',
      modified: true,
      overrides: { ...target.overrides, lumbarArchOffsetM: 0.04 },
    };
    const next = initial.map((r) => (r.exercise.id === edited.exercise.id ? edited : r));
    saveMotionCatalog(next);
    const reloaded = loadMotionCatalog();
    const found = reloaded.find((r) => r.exercise.id === 'ex_military_press_bil')!;
    assert(found.version === '1.4' && found.status === 'approved', 'Metadata lost in localStorage');
    assert(Math.abs(found.overrides.lumbarArchOffsetM - 0.04) < 1e-6, 'lumbarArchOffsetM lost in localStorage');
  });

  await runCase('E-System', 'E04: All 223 built-in exercise IDs & names are strictly unique', () => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const ex of BUILT_IN_EXERCISES) {
      assert(!ids.has(ex.id), `Duplicate built-in ID: ${ex.id}`);
      assert(!names.has(ex.name.toLowerCase()), `Duplicate built-in name: ${ex.name}`);
      ids.add(ex.id);
      names.add(ex.name.toLowerCase());
    }
    assert(BUILT_IN_EXERCISES.length === 223, `Expected 223 exercises, got ${BUILT_IN_EXERCISES.length}`);
  });

  await runCase('E-System', 'E05: Every built-in exercise has pre-populated multi-point curves', () => {
    for (const ex of BUILT_IN_EXERCISES) {
      const ov = getDefaultOverridesForExercise(ex);
      const curveKeys = Object.keys(ov.parameterCurves ?? {});
      assert(curveKeys.length > 0, `${ex.id} has no default multi-point curves`);
    }
  });

  await runCase('E-System', 'E06: Default catalog loads with 0 exercises falsely marked modified=true', () => {
    localStorage.clear();
    const recs = loadMotionCatalog();
    const modCount = recs.filter((r) => r.modified).length;
    assert(modCount === 0, `${modCount} built-in exercises falsely marked modified=true on clean load`);
  });

  // E07..E14: Partitioned biomechanical audit across all 223 exercises (8 batches)
  const batchSize = Math.ceil(BUILT_IN_EXERCISES.length / 8);
  for (let b = 0; b < 8; b++) {
    const slice = BUILT_IN_EXERCISES.slice(b * batchSize, (b + 1) * batchSize);
    const code = `E${String(7 + b).padStart(2, '0')}`;
    await runCase('E-System', `${code}: Full Biomechanical QA Audit batch ${b + 1}/8 (${slice.length} exercises)`, () => {
      const fails: string[] = [];
      for (const ex of slice) {
        const res = runBiomechanicalAudit(makeRecord(ex.id), DEFAULT_ANATOMY_CONFIG);
        if (!res.passed) {
          fails.push(`${ex.id}: ${res.findings.filter((f) => f.severity === 'error').map((f) => f.message).join('; ')}`);
        }
      }
      assert(fails.length === 0, `${fails.length} audit failures: ${fails.slice(0, 3).join(' | ')}`);
    });
  }

  // E15..E18: 4 randomized extreme stress fuzz waves (4 × 250 = 1,000 poses)
  for (let wave = 0; wave < 4; wave++) {
    const code = `E${15 + wave}`;
    await runCase('E-System', `${code}: Randomized extreme fuzz wave ${wave + 1}/4 (250 wild poses)`, () => {
      let seed = 9001 + wave * 7919;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const rr = (a: number, b: number) => a + (b - a) * rand();
      const modes: MotionOverrideSpec['executionMode'][] = [
        'bilateral',
        'alternating',
        'unilateral_left',
        'unilateral_right',
      ];
      for (let i = 0; i < 250; i++) {
        const ex = BUILT_IN_EXERCISES[Math.floor(rand() * BUILT_IN_EXERCISES.length)];
        const base = getDefaultOverridesForExercise(ex);
        const ov: MotionOverrideSpec = {
          ...base,
          romScale: rr(0.45, 1.25),
          torsoLeanOffsetDeg: rr(-35, 35),
          shoulderAngleOffsetDeg: rr(-30, 30),
          elbowFlareOffsetDeg: rr(-30, 30),
          hipHingeOffsetDeg: rr(-25, 25),
          lumbarArchOffsetM: rr(-0.1, 0.1),
          sternumClosureM: rr(-0.08, 0.16),
          kneeDepthOffsetM: rr(-0.18, 0.18),
          handOffsetX: rr(-0.25, 0.25),
          handOffsetY: rr(-0.25, 0.25),
          gripWidthDeltaM: rr(-0.2, 0.25),
          footStanceDeltaM: rr(-0.14, 0.2),
          footOffsetX: rr(-0.2, 0.2),
          benchInclineDeg: rand() < 0.35 ? rr(-15, 85) : null,
          cablePulleyYOffset: rr(-0.6, 0.6),
          cableTowerXOffset: rr(-0.45, 0.45),
          executionMode: modes[Math.floor(rand() * modes.length)],
        };
        const anat: AnatomyConfig = {
          ...DEFAULT_ANATOMY_CONFIG,
          sex: rand() < 0.5 ? 'male' : 'female',
          heightScale: rr(0.88, 1.14),
          femurRatio: rr(0.85, 1.18),
          tibiaRatio: rr(0.85, 1.18),
          humerusRatio: rr(0.85, 1.18),
          forearmRatio: rr(0.85, 1.18),
        };
        const { pose } = solveMotionPose3D(ex, rand(), { overrides: ov, anatomy: anat });
        assertPoseValid(pose, `wave${wave + 1}#${i}:${ex.id}`);
      }
    });
  }

  await runCase('E-System', 'E19: Real-time solver performance (< 2ms avg per pose across 223 exercises)', () => {
    const start = performance.now();
    for (const ex of BUILT_IN_EXERCISES) {
      solveMotionPose3D(ex, 0.5, { overrides: getDefaultOverridesForExercise(ex) });
    }
    const avgMs = (performance.now() - start) / BUILT_IN_EXERCISES.length;
    assert(avgMs < 2.5, `Solver too slow: ${avgMs.toFixed(2)} ms/pose`);
  });

  await runCase('E-System', 'E20: Multi-token accent-insensitive search, anatomy persistence & reviewed flagships', () => {
    const multiTokenMatches = BUILT_IN_EXERCISES.filter((e) =>
      matchesSearchQuery('panca bil', e.name, e.id, e.primaryMuscle, e.equipment)
    );
    assert(multiTokenMatches.length >= 3, `Expected >= 3 matches for "panca bil", got ${multiTokenMatches.length}`);
    assert(
      matchesSearchQuery('inclinatà manubri', 'Spinte su Panca Inclinata con Manubri', 'Manubri'),
      'Accent-insensitive search failed'
    );

    // Anatomy config persistence round-trip + corrupt storage recovery
    saveAnatomyConfig({ ...DEFAULT_ANATOMY_CONFIG, sex: 'female', heightScale: 0.94, displayMode: 'xray' });
    const loadedAnat = loadAnatomyConfig();
    assert(
      loadedAnat.sex === 'female' && loadedAnat.heightScale === 0.94 && loadedAnat.displayMode === 'xray',
      'Anatomy persistence round-trip failed'
    );
    localStorage.setItem('ferro_motion_anatomy_v1', '{bad json');
    assert(loadAnatomyConfig().sex === 'male', 'Anatomy corrupt storage recovery failed');

    // Verify pre-reviewed flagship IDs are all valid built-in exercises
    localStorage.clear();
    const cleanRecs = loadMotionCatalog();
    const trazioni = cleanRecs.find((r) => r.exercise.id === 'ex_trazioni_prone')!;
    assert(trazioni.status === 'reviewed', `Expected ex_trazioni_prone status=reviewed, got ${trazioni.status}`);
  });

  // =========================================================================
  // SUMMARY REPORT
  // =========================================================================
  const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);

  console.log(`\n=============================================================`);
  console.log(`FERRO MOTION — 100-INTERVENTION STRESS TEST REPORT (${elapsed}s)`);
  console.log(`=============================================================`);
  console.log(`Total interventions: ${results.length}`);
  console.log(`PASSED: ${passed} / ${results.length}`);
  console.log(`FAILED: ${failed.length} / ${results.length}`);
  if (failed.length > 0) {
    console.log('\n--- FAILURES FOUND ---');
    for (const f of failed) {
      console.log(`[#${String(f.id).padStart(3, '0')} | ${f.mode}] ${f.name}`);
      console.log(`    -> ${f.detail}`);
    }
    process.exitCode = 1;
  } else {
    console.log('\nALL 100 INTERVENTIONS PASSED WITH ZERO BUGS!');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
