import { BUILT_IN_EXERCISES } from '../exercises/exercises';
import {
  VERIFIED_MOTION_OVERRIDES,
  type VerifiedExerciseOverrideEntry,
} from '../exercises/verifiedMotionOverrides';
import type { EquipmentType, Exercise } from '../types/gym';
import {
  DEFAULT_ANATOMY_CONFIG,
  DEFAULT_MOTION_OVERRIDES,
  type AnatomyConfig,
  type AnimatableParamKey,
  type ApprovalStatus,
  type ExerciseAuditReport,
  type MotionExerciseRecord,
  type MotionOverrideSpec,
} from '../types/motion';
import { getDefaultOverridesForExercise } from './defaultMultiPointCurves';
import { isOverrideModified, solveMotionPose3D } from './motionEditorEngine';

const STORAGE_KEY = 'ferro_motion_catalog_v1';
const ANATOMY_STORAGE_KEY = 'ferro_motion_anatomy_v1';
let variantIdCounter = 0;

/**
 * Accent-insensitive multi-token search matcher (e.g. "panca bil" matches "Panca Piana con Bilanciere").
 */
export function matchesSearchQuery(query: string, ...fields: Array<string | undefined>): boolean {
  const normalizedQuery = query
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!normalizedQuery) return true;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = fields
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  return tokens.every((tok) => haystack.includes(tok));
}

export function loadAnatomyConfig(): AnatomyConfig {
  try {
    const raw = localStorage.getItem(ANATOMY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ANATOMY_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AnatomyConfig>;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_ANATOMY_CONFIG };
    return {
      ...DEFAULT_ANATOMY_CONFIG,
      ...parsed,
      transparentGroups: Array.isArray(parsed.transparentGroups)
        ? parsed.transparentGroups.filter((g): g is string => typeof g === 'string')
        : [],
    };
  } catch {
    return { ...DEFAULT_ANATOMY_CONFIG };
  }
}

export function saveAnatomyConfig(anatomy: AnatomyConfig): void {
  try {
    localStorage.setItem(ANATOMY_STORAGE_KEY, JSON.stringify(anatomy));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

interface PersistedOverlay {
  customVariants: MotionExerciseRecord[];
  patchesById: Record<
    string,
    {
      version: string;
      status: ApprovalStatus;
      reviewerNote: string;
      updatedAtIso: string;
      overrides: MotionOverrideSpec;
      lastAudit?: ExerciseAuditReport;
      equipment?: EquipmentType;
      name?: string;
      lastExportedHash?: string;
      lastExportedAtIso?: string;
    }
  >;
}

const PRE_APPROVED_FLAGSHIP_IDS = new Set([
  '1',   // Panca piana bilanciere
  '17',  // Squat
  '53',  // Stacco da terra
  '9',   // Military press
  '7',   // Rematore bilanciere
  '5',   // Lat machine
  '24',  // Hip thrust
  '107', // Curl bilanciere EZ
  '184', // push down corda
  '144', // Leg press 45°
  '10',  // Alzate laterali
  '22',  // Stacco rumeno
]);

const PRE_REVIEWED_IDS = new Set([
  '3',   // Panca inclinata bilanciere
  '63',  // Panca piana manubri
  '140', // Squat frontale
  '142', // Squat bulgaro unilaterale
  '67',  // Dip alle parallele
  '8',   // Trazioni
  '21',  // Leg extension
  '150', // Leg curl prone
  '95',  // Facepull corda
  '6',   // Pulley basso
]);

function cloneParameterCurves(
  curves?: MotionOverrideSpec['parameterCurves']
): MotionOverrideSpec['parameterCurves'] {
  if (!curves) return {};
  const out: NonNullable<MotionOverrideSpec['parameterCurves']> = {};
  for (const [k, pts] of Object.entries(curves)) {
    if (Array.isArray(pts) && pts.length > 0) {
      out[k as keyof typeof out] = pts.map((pt) => ({ ...pt }));
    }
  }
  return out;
}

function cloneOverrides(o: MotionOverrideSpec): MotionOverrideSpec {
  return {
    ...DEFAULT_MOTION_OVERRIDES,
    ...o,
    tempo: { ...DEFAULT_MOTION_OVERRIDES.tempo, ...(o.tempo ?? {}) },
    keyframes: Array.isArray(o.keyframes)
      ? o.keyframes.map((k) => ({ lumbarArchDelta: 0, sternumClosureDelta: 0, ...k }))
      : [],
    parameterCurves: cloneParameterCurves(o.parameterCurves),
  };
}

/**
 * Deterministic FNV-1a hash of an exercise's biomechanical parameters, version,
 * and solved keyframe joint signature so Ferro Motion detects both config edits
 * and solver-level biomechanical fixes for incremental GymEngine / media updates.
 */
export function computeRecordHash(record: MotionExerciseRecord): string {
  const q = (v: number) => Math.round(v * 200);
  const samplePose = (u: number) => {
    const { pose } = solveMotionPose3D(record.exercise, u, {
      sourcePoseId: record.sourcePoseId,
      overrides: record.overrides,
    });
    return [
      q(pose.pelvisCenter.x), q(pose.pelvisCenter.y),
      q(pose.neckBase.x), q(pose.neckBase.y),
      q(pose.head.x), q(pose.head.y),
      q(pose.shoulders.right.x), q(pose.shoulders.right.y), q(pose.shoulders.right.z),
      q(pose.elbows.right.x), q(pose.elbows.right.y), q(pose.elbows.right.z),
      q(pose.wrists.right.x), q(pose.wrists.right.y), q(pose.wrists.right.z),
      q(pose.knees.right.x), q(pose.knees.right.y),
    ];
  };
  const payload = JSON.stringify({
    id: record.exercise.id,
    sourcePoseId: record.sourcePoseId,
    name: record.exercise.name,
    equipment: record.exercise.equipment,
    version: record.version,
    overrides: record.overrides,
    poseSig: [samplePose(0), samplePose(0.5)],
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function isChangedSinceLastExport(record: MotionExerciseRecord): boolean {
  if (!record.lastExportedHash) return record.modified || record.status === 'approved';
  return computeRecordHash(record) !== record.lastExportedHash;
}

function createInitialRecord(ex: Exercise): MotionExerciseRecord {
  let initialStatus: ApprovalStatus = 'auto_passed';
  if (PRE_APPROVED_FLAGSHIP_IDS.has(ex.id)) initialStatus = 'approved';
  else if (PRE_REVIEWED_IDS.has(ex.id)) initialStatus = 'reviewed';

  return {
    exercise: ex,
    sourcePoseId: ex.sourcePoseId ?? ex.id,
    version: initialStatus === 'approved' ? '1.2' : '1.0',
    status: initialStatus,
    reviewerNote:
      initialStatus === 'approved'
        ? 'Validato geometricamente e revisionato visivamente per GymEngine.'
        : initialStatus === 'reviewed'
          ? 'Inquadratura e traiettoria verificate in revisione visiva.'
          : '',
    updatedAtIso: '2026-10-16T09:00:00.000Z',
    modified: false,
    overrides: getDefaultOverridesForExercise(ex),
  };
}

function readOverlay(): PersistedOverlay {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { customVariants: [], patchesById: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedOverlay>;
    return {
      customVariants: Array.isArray(parsed.customVariants) ? parsed.customVariants : [],
      patchesById:
        parsed.patchesById && typeof parsed.patchesById === 'object' ? parsed.patchesById : {},
    };
  } catch {
    return { customVariants: [], patchesById: {} };
  }
}

function applyVerifiedEntryToRecord(
  baseRec: MotionExerciseRecord,
  entry: VerifiedExerciseOverrideEntry
): MotionExerciseRecord {
  const mergedOverrides = cloneOverrides(entry.overrides);
  const equipment = (entry.equipment || baseRec.exercise.equipment) as EquipmentType;
  return {
    ...baseRec,
    exercise: {
      ...baseRec.exercise,
      name: entry.name || baseRec.exercise.name,
      equipment,
    },
    sourcePoseId: entry.sourcePoseId || baseRec.sourcePoseId,
    version: entry.version || baseRec.version,
    status: entry.status || baseRec.status,
    reviewerNote: entry.reviewerNote ?? baseRec.reviewerNote,
    overrides: mergedOverrides,
    modified: isOverrideModified(mergedOverrides, baseRec.overrides),
  };
}

/**
 * Pure, deterministic published catalog built strictly from repository code
 * (`BUILT_IN_EXERCISES` + committed `VERIFIED_MOTION_OVERRIDES`), with zero localStorage access.
 * Used by `?embed=1` and the build-time `catalog-index.json` generator.
 */
export function buildPublishedCatalog(): MotionExerciseRecord[] {
  const verifiedById = new Map<string, VerifiedExerciseOverrideEntry>(
    VERIFIED_MOTION_OVERRIDES.map((entry) => [entry.id, entry])
  );
  const builtInById = new Map<string, Exercise>(BUILT_IN_EXERCISES.map((ex) => [ex.id, ex]));

  const baseRecords = BUILT_IN_EXERCISES.map((ex) => {
    const rec = createInitialRecord(ex);
    const verified = verifiedById.get(ex.id);
    return verified ? applyVerifiedEntryToRecord(rec, verified) : rec;
  });

  const committedVariants: MotionExerciseRecord[] = [];
  for (const entry of VERIFIED_MOTION_OVERRIDES) {
    if (builtInById.has(entry.id)) continue;
    const parentEx = entry.parentExerciseId ? builtInById.get(entry.parentExerciseId) : undefined;
    if (!parentEx) continue;
    const mergedOverrides = cloneOverrides(entry.overrides);
    committedVariants.push({
      exercise: {
        ...parentEx,
        id: entry.id,
        name: entry.name,
        equipment: (entry.equipment || parentEx.equipment) as EquipmentType,
        sourcePoseId: entry.sourcePoseId || parentEx.sourcePoseId || parentEx.id,
        isCustom: true,
      },
      sourcePoseId: entry.sourcePoseId || parentEx.sourcePoseId || parentEx.id,
      parentExerciseId: entry.parentExerciseId ?? undefined,
      version: entry.version || '1.0',
      status: entry.status || 'draft',
      reviewerNote: entry.reviewerNote ?? '',
      updatedAtIso: '2026-10-16T09:00:00.000Z',
      modified: true,
      overrides: mergedOverrides,
    });
  }

  return [...committedVariants, ...baseRecords];
}

export function loadMotionCatalog(options?: {
  ignoreLocalOverlay?: boolean;
}): MotionExerciseRecord[] {
  const publishedRecords = buildPublishedCatalog();
  if (options?.ignoreLocalOverlay) {
    return publishedRecords;
  }

  const overlay = readOverlay();
  const publishedIds = new Set(publishedRecords.map((r) => r.exercise.id));

  const mergedPublished = publishedRecords.map((rec) => {
    const patch = overlay.patchesById[rec.exercise.id];
    if (!patch) return rec;

    const mergedOverrides = cloneOverrides(patch.overrides);
    // Upgrade legacy symmetric 1.4/0.2/1.4/0.2 default tempo to the new 2.4/0.2/0.8/0.2 hypertrophy TUT
    const t = mergedOverrides.tempo;
    if (
      Math.abs(t.eccentricSec - 1.4) < 1e-3 &&
      Math.abs(t.bottomPauseSec - 0.2) < 1e-3 &&
      Math.abs(t.concentricSec - 1.4) < 1e-3 &&
      Math.abs(t.topPauseSec - 0.2) < 1e-3
    ) {
      mergedOverrides.tempo = { ...DEFAULT_MOTION_OVERRIDES.tempo };
    }
    // Upgrade legacy patches created before multi-point curves were introduced
    const existingCurveKeys = Object.keys(mergedOverrides.parameterCurves ?? {});
    if (existingCurveKeys.length === 0 && rec.overrides.parameterCurves) {
      const upgradedCurves = { ...(mergedOverrides.parameterCurves ?? {}) };
      for (const [k, pts] of Object.entries(rec.overrides.parameterCurves)) {
        const key = k as AnimatableParamKey;
        if (Math.abs(mergedOverrides[key] ?? 0) < 1e-4 && Array.isArray(pts)) {
          upgradedCurves[key] = pts.map((pt) => ({ ...pt }));
        }
      }
      mergedOverrides.parameterCurves = upgradedCurves;
    }

    const defaultBaseline = getDefaultOverridesForExercise(rec.exercise);
    return {
      ...rec,
      exercise: {
        ...rec.exercise,
        name: patch.name ?? rec.exercise.name,
        equipment: patch.equipment ?? rec.exercise.equipment,
      },
      version: patch.version,
      status: patch.status,
      reviewerNote: patch.reviewerNote,
      updatedAtIso: patch.updatedAtIso,
      overrides: mergedOverrides,
      modified: isOverrideModified(mergedOverrides, defaultBaseline),
      lastAudit: patch.lastAudit,
      lastExportedHash: patch.lastExportedHash,
      lastExportedAtIso: patch.lastExportedAtIso,
    };
  });

  const localVariants = overlay.customVariants
    .filter((v) => v?.exercise?.id && !publishedIds.has(v.exercise.id))
    .map((v) => ({
      ...v,
      overrides: cloneOverrides(v.overrides),
    }));

  return [...localVariants, ...mergedPublished];
}

export function saveMotionCatalog(records: MotionExerciseRecord[]): void {
  try {
    const publishedById = new Map<string, MotionExerciseRecord>(
      buildPublishedCatalog().map((r) => [r.exercise.id, r])
    );
    const customVariants: MotionExerciseRecord[] = [];
    const patchesById: PersistedOverlay['patchesById'] = {};

    for (const r of records) {
      const pubRec = publishedById.get(r.exercise.id);
      if (!pubRec) {
        customVariants.push(r);
      } else {
        const changed =
          computeRecordHash(r) !== computeRecordHash(pubRec) ||
          r.status !== pubRec.status ||
          r.version !== pubRec.version ||
          r.reviewerNote !== pubRec.reviewerNote ||
          Boolean(r.lastAudit) ||
          Boolean(r.lastExportedHash);
        if (changed) {
          patchesById[r.exercise.id] = {
            version: r.version,
            status: r.status,
            reviewerNote: r.reviewerNote,
            updatedAtIso: r.updatedAtIso,
            overrides: r.overrides,
            lastAudit: r.lastAudit,
            equipment: r.exercise.equipment,
            name: r.exercise.name,
            lastExportedHash: r.lastExportedHash,
            lastExportedAtIso: r.lastExportedAtIso,
          };
        }
      }
    }

    const payload: PersistedOverlay = { customVariants, patchesById };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function bumpVersionString(v: string): string {
  const parts = v.split('.').map((n) => parseInt(n, 10));
  if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    return `${parts[0]}.${parts[1] + 1}`;
  }
  return '1.1';
}

export function sanitizeVariantName(rawName: string, equipment: EquipmentType): string {
  let cleaned = rawName.trim();
  if (equipment !== 'Multipower (Smith)') {
    cleaned = cleaned
      .replace(/\s*\([^)]*(?:smith|multipower)[^)]*\)/gi, '')
      .replace(/\s+(?:al|su)\s+multipower\b/gi, '')
      .replace(/\s+smith\s+machine\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+—\s+—\s+/g, ' — ')
      .trim();
  }
  return cleaned || rawName.trim();
}

export function createVariantRecord(
  parent: MotionExerciseRecord,
  options: {
    name: string;
    variantLabel: string;
    equipment?: EquipmentType;
    overrides: MotionOverrideSpec;
    note?: string;
  }
): MotionExerciseRecord {
  const rawEquipment = options.equipment ?? parent.exercise.equipment;
  const finalEquipment: EquipmentType =
    options.overrides.executionMode !== 'bilateral' &&
    (rawEquipment === 'Bilanciere' || rawEquipment === 'Multipower (Smith)')
      ? 'Manubri'
      : rawEquipment;
  const finalName = sanitizeVariantName(options.name, finalEquipment);
  const slug = finalName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  variantIdCounter += 1;
  const uniqueSuffix = `${Date.now().toString(36).slice(-4)}_${variantIdCounter.toString(36)}`;
  const newId = `var_${slug}_${uniqueSuffix}`;

  const newExercise: Exercise = {
    ...parent.exercise,
    id: newId,
    name: finalName,
    equipment: finalEquipment,
    isCustom: true,
  };

  return {
    exercise: newExercise,
    sourcePoseId: parent.sourcePoseId,
    parentExerciseId: parent.exercise.id,
    variantLabel: options.variantLabel,
    version: '1.0',
    status: 'draft',
    reviewerNote:
      options.note ||
      `Variante generata da "${parent.exercise.name}" (${options.variantLabel}). Richiede verifica prima della pubblicazione.`,
    updatedAtIso: new Date().toISOString(),
    modified: true,
    overrides: cloneOverrides(options.overrides),
  };
}

/**
 * Exports a complete portable backup of all custom variants, biomechanical overrides,
 * QA approval statuses, reviewer notes, and export hashes.
 */
export function buildWorkspaceBackupJson(records: MotionExerciseRecord[]): string {
  const builtInIds = new Set(BUILT_IN_EXERCISES.map((e) => e.id));
  const customVariants = records.filter((r) => !builtInIds.has(r.exercise.id));
  const modifiedBuiltIns = records
    .filter((r) => builtInIds.has(r.exercise.id) && (r.modified || r.status !== 'auto_passed' || Boolean(r.reviewerNote) || Boolean(r.lastExportedHash)))
    .map((r) => ({
      exerciseId: r.exercise.id,
      name: r.exercise.name,
      equipment: r.exercise.equipment,
      version: r.version,
      status: r.status,
      reviewerNote: r.reviewerNote,
      updatedAtIso: r.updatedAtIso,
      overrides: r.overrides,
      lastExportedHash: r.lastExportedHash,
      lastExportedAtIso: r.lastExportedAtIso,
    }));

  return JSON.stringify(
    {
      schemaVersion: 'ferro.motion.backup.v1',
      exportedAtIso: new Date().toISOString(),
      license: 'MIT (original biomechanical parameters & metadata)',
      customVariants,
      modifiedBuiltIns,
    },
    null,
    2
  );
}

export interface ImportCatalogResult {
  records: MotionExerciseRecord[];
  importedCount: number;
  focusExerciseId?: string;
  summary: string;
}

/**
 * Imports either a single community `.patch.json` correction OR a full Ferro Motion workspace backup.
 */
export function importWorkspaceBackupOrPatch(
  rawJson: string,
  currentRecords: MotionExerciseRecord[]
): ImportCatalogResult {
  const parsedRaw: unknown = JSON.parse(rawJson);
  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    throw new Error(
      'Formato JSON non riconosciuto. Carica un file .patch.json o un backup Ferro Motion.'
    );
  }
  const parsed = parsedRaw as Record<string, unknown>;

  // Case 1: Community correction patch (.patch.json)
  if (parsed.contributionType === 'biomechanical_correction' && typeof parsed.exerciseId === 'string') {
    const targetId = parsed.exerciseId;
    const overrides = cloneOverrides((parsed.overrides as MotionOverrideSpec) ?? DEFAULT_MOTION_OVERRIDES);
    const note =
      typeof parsed.proposedSummary === 'string' && parsed.proposedSummary.trim()
        ? `[Patch Community] ${parsed.proposedSummary.trim()}`
        : '[Patch Community] Correzione biomeccanica importata per revisione.';

    let matched = false;
    const next = currentRecords.map((r) => {
      if (r.exercise.id !== targetId) return r;
      matched = true;
      const baseline = getDefaultOverridesForExercise(r.exercise);
      return {
        ...r,
        overrides,
        modified: isOverrideModified(overrides, baseline),
        status: 'draft' as ApprovalStatus,
        reviewerNote: note,
        updatedAtIso: new Date().toISOString(),
      };
    });

    if (!matched) {
      throw new Error(`Esercizio '${targetId}' non trovato nel catalogo locale.`);
    }
    return {
      records: next,
      importedCount: 1,
      focusExerciseId: targetId,
      summary: `Patch applicata su "${targetId}" (stato impostato su Bozza per revisione visiva).`,
    };
  }

  // Case 2: Full Ferro Motion workspace backup
  if (parsed.schemaVersion === 'ferro.motion.backup.v1') {
    const incomingVariants = Array.isArray(parsed.customVariants)
      ? (parsed.customVariants as MotionExerciseRecord[])
      : [];
    const incomingPatches = Array.isArray(parsed.modifiedBuiltIns)
      ? (parsed.modifiedBuiltIns as {
          exerciseId: string;
          name?: string;
          equipment?: EquipmentType;
          version: string;
          status: ApprovalStatus;
          reviewerNote: string;
          updatedAtIso: string;
          overrides: MotionOverrideSpec;
          lastExportedHash?: string;
          lastExportedAtIso?: string;
        }[])
      : [];

    const patchMap = new Map(incomingPatches.map((p) => [p.exerciseId, p]));
    const existingIds = new Set(currentRecords.map((r) => r.exercise.id));

    let count = 0;
    const updatedBase = currentRecords.map((r) => {
      const p = patchMap.get(r.exercise.id);
      if (!p) return r;
      count += 1;
      const merged = cloneOverrides(p.overrides);
      const baseline = getDefaultOverridesForExercise(r.exercise);
      return {
        ...r,
        exercise: {
          ...r.exercise,
          name: p.name ?? r.exercise.name,
          equipment: p.equipment ?? r.exercise.equipment,
        },
        version: p.version || r.version,
        status: p.status || r.status,
        reviewerNote: p.reviewerNote ?? r.reviewerNote,
        updatedAtIso: p.updatedAtIso || new Date().toISOString(),
        overrides: merged,
        modified: isOverrideModified(merged, baseline),
        lastExportedHash: p.lastExportedHash ?? r.lastExportedHash,
        lastExportedAtIso: p.lastExportedAtIso ?? r.lastExportedAtIso,
      };
    });

    const newVariants = incomingVariants
      .filter((v) => v?.exercise?.id && !existingIds.has(v.exercise.id))
      .map((v) => ({
        ...v,
        overrides: cloneOverrides(v.overrides),
      }));
    count += newVariants.length;

    return {
      records: [...newVariants, ...updatedBase],
      importedCount: count,
      focusExerciseId: newVariants[0]?.exercise.id ?? incomingPatches[0]?.exerciseId,
      summary: `Backup importato: ${incomingPatches.length} esercizi aggiornati e ${newVariants.length} nuove varianti aggiunte.`,
    };
  }

  throw new Error(
    'Formato JSON non riconosciuto. Carica un file .patch.json o un backup Ferro Motion.'
  );
}

/**
 * Generates a ready-to-commit TypeScript registry file for the open-source Ferro Motion repository.
 */
export function buildGitHubCommitFile(records: MotionExerciseRecord[]): string {
  const touched = records.filter((r) => r.modified || Boolean(r.parentExerciseId) || r.status === 'approved');
  const entries = touched.map((r) => ({
    id: r.exercise.id,
    sourcePoseId: r.sourcePoseId,
    parentExerciseId: r.parentExerciseId ?? null,
    name: r.exercise.name,
    equipment: r.exercise.equipment,
    version: r.version,
    status: r.status,
    hash: computeRecordHash(r),
    reviewerNote: r.reviewerNote,
    overrides: r.overrides,
  }));

  return `// Auto-generated by Ferro Motion Studio (${new Date().toISOString()})
// Drop-in replacement file: save/replace \`src/exercises/verifiedMotionOverrides.ts\`, then commit & push to \`main\`
// License: MIT (original biomechanical overrides & catalog QA metadata)
import type { ApprovalStatus, MotionOverrideSpec } from '../types/motion';

export interface VerifiedExerciseOverrideEntry {
  id: string;
  sourcePoseId: string;
  parentExerciseId: string | null;
  name: string;
  equipment: string;
  version: string;
  status: ApprovalStatus;
  hash: string;
  reviewerNote: string;
  overrides: MotionOverrideSpec;
}

export const VERIFIED_MOTION_OVERRIDES: VerifiedExerciseOverrideEntry[] = ${JSON.stringify(entries, null, 2)};
`;
}
