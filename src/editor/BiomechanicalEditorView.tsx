import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Download,
  Eye,
  EyeOff,
  GitCompareArrows,
  Maximize2,
  Minimize2,
  Move3d,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scan,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { matchesSearchQuery, sanitizeVariantName } from '../core/catalogStore';
import { getDefaultOverridesForExercise } from '../core/defaultMultiPointCurves';
import {
  evaluateTempoPhase,
  getTotalTempoDuration,
  isOverrideModified,
  solveMotionPose3D,
} from '../core/motionEditorEngine';
import { buildVariantOverrides, VARIANT_PRESETS } from '../exercises/variantPresets';
import { EQUIPMENT_TYPES } from '../exercises/exercises';
import {
  MotionViewport3D,
  type LiveTelemetrySnapshot,
} from '../player/MotionViewport3D';
import type { EquipmentType } from '../types/gym';
import {
  APPROVAL_STATUS_META,
  DEFAULT_ANATOMY_CONFIG,
  DEFAULT_MOTION_OVERRIDES,
  TRANSPARENCY_DISTRICTS,
  type AnatomyConfig,
  type AnatomyViewMode,
  type AnimatableParamKey,
  type CameraPresetId,
  type CurvePoint,
  type ExecutionMode,
  type GizmoHandleId,
  type KeyframeAdjustment,
  type MotionExerciseRecord,
  type MotionOverrideSpec,
} from '../types/motion';
import { MultiPointSliderRow } from './MultiPointSliderRow';

interface BiomechanicalEditorViewProps {
  record: MotionExerciseRecord;
  allRecords: MotionExerciseRecord[];
  anatomy: AnatomyConfig;
  timelineU: number;
  playing: boolean;
  onSelectRecord: (id: string) => void;
  onUpdateOverrides: (next: MotionOverrideSpec) => void;
  onResetOverrides: () => void;
  hasUnsavedChanges?: boolean;
  onSaveChanges?: () => void;
  onDiscardChanges?: () => void;
  onUpdateAnatomy: (next: AnatomyConfig) => void;
  onCreateVariant: (opts: {
    name: string;
    variantLabel: string;
    equipment?: EquipmentType;
    overrides: MotionOverrideSpec;
    note?: string;
  }) => void;
  onDeleteVariant?: (id: string) => void;
  onTimelineChange: (u: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onNavigateToQuality: () => void;
  onNavigateToExport: () => void;
}

type InspectorTab = 'motion' | 'keyframes' | 'anatomy' | 'variants';

const CAMERA_PRESETS: { id: CameraPresetId; label: string }[] = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Fronte' },
  { id: 'side', label: 'Lato' },
  { id: 'back', label: 'Retro' },
  { id: 'top', label: 'Alto' },
];

const EXECUTION_MODES: { id: ExecutionMode; label: string }[] = [
  { id: 'bilateral', label: 'Bilaterale' },
  { id: 'alternating', label: 'Alternata' },
  { id: 'unilateral_left', label: 'Unilat. Sx' },
  { id: 'unilateral_right', label: 'Unilat. Dx' },
];

const VIEW_MODES: { id: AnatomyViewMode; label: string }[] = [
  { id: 'ecorche', label: 'Muscolare' },
  { id: 'skeleton', label: 'Scheletrica' },
  { id: 'simplified', label: 'Semplificata' },
  { id: 'xray', label: 'Raggi X' },
];

const BENCH_QUICK_ANGLES: { label: string; value: number | null }[] = [
  { label: 'Auto', value: null },
  { label: '-15°', value: -15 },
  { label: '0°', value: 0 },
  { label: '15°', value: 15 },
  { label: '30°', value: 30 },
  { label: '45°', value: 45 },
  { label: '60°', value: 60 },
];

const PHASE_LABELS: Record<LiveTelemetrySnapshot['phase'], string> = {
  eccentric: 'Eccentrica',
  bottom_pause: 'Fermo in basso',
  concentric: 'Concentrica',
  top_pause: 'Fermo in alto',
};

const SliderRow: React.FC<{
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}> = ({ label, valueText, min, max, step, value, onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-slate-300 font-medium">{label}</span>
      <span className="font-mono-tabular text-slate-200">{valueText}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
      className="w-full fm-slider"
    />
  </div>
);

export const BiomechanicalEditorView: React.FC<BiomechanicalEditorViewProps> = ({
  record,
  allRecords,
  anatomy,
  timelineU,
  playing,
  onSelectRecord,
  onUpdateOverrides,
  onResetOverrides,
  hasUnsavedChanges = false,
  onSaveChanges,
  onDiscardChanges,
  onUpdateAnatomy,
  onCreateVariant,
  onDeleteVariant,
  onTimelineChange,
  onPlayingChange,
  onNavigateToQuality,
  onNavigateToExport,
}) => {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('motion');
  const [justSaved, setJustSaved] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [cameraResetNonce, setCameraResetNonce] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showTrajectory, setShowTrajectory] = useState(true);
  const [enableGizmos, setEnableGizmos] = useState(false);
  const [showFramingGuide, setShowFramingGuide] = useState(false);
  const [showBeforeGhost, setShowBeforeGhost] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [timelineExpanded, setTimelineExpanded] = useState(true);
  const [highlightedGroup, setHighlightedGroup] = useState<string | null>(null);
  const [highlightedLabel, setHighlightedLabel] = useState<string | null>(null);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [spineCurveExpandNonce, setSpineCurveExpandNonce] = useState(0);

  useEffect(() => {
    setJustSaved(false);
  }, [record.exercise.id]);

  const handleSaveClick = () => {
    if (!onSaveChanges) return;
    onSaveChanges();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };
  const [telemetry, setTelemetry] = useState<LiveTelemetrySnapshot>({
    phase: 'eccentric',
    primaryJointKey: 'shoulder',
    primaryAngleDeg: 90,
    tensionPct: 50,
    stretchPct: 40,
    totalDurationSec: 3.2,
  });

  // Custom variant form state
  const [customVariantName, setCustomVariantName] = useState('');
  const [customVariantEquip, setCustomVariantEquip] = useState<EquipmentType>(
    record.exercise.equipment
  );
  const [quickSearch, setQuickSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  // Keep variant equipment selector and selected keyframe synced whenever active exercise changes
  useEffect(() => {
    setCustomVariantEquip(record.exercise.equipment);
    setSelectedKeyframeId(null);
  }, [record.exercise.id, record.exercise.equipment]);

  // Close exercise picker dropdown on Escape
  useEffect(() => {
    if (!pickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen]);

  const overrides = record.overrides;
  const totalDur = getTotalTempoDuration(overrides.tempo);
  const tempoInfo = evaluateTempoPhase(timelineU, overrides.tempo);
  const statusMeta = APPROVAL_STATUS_META[record.status];
  const defaultBaseline = useMemo(
    () => getDefaultOverridesForExercise(record.exercise),
    [record.exercise]
  );
  const hasChanges = isOverrideModified(overrides, defaultBaseline);

  const selectedKeyframe = useMemo(
    () => overrides.keyframes.find((k) => k.id === selectedKeyframeId) ?? null,
    [overrides.keyframes, selectedKeyframeId]
  );

  const filteredQuickList = useMemo(() => {
    if (!quickSearch.trim()) return allRecords.slice(0, 40);
    return allRecords
      .filter((r) =>
        matchesSearchQuery(
          quickSearch,
          r.exercise.name,
          r.exercise.id,
          r.exercise.primaryMuscle,
          r.exercise.equipment,
          r.variantLabel
        )
      )
      .slice(0, 40);
  }, [allRecords, quickSearch]);

  const sortedPresets = useMemo(() => {
    return [...VARIANT_PRESETS].sort((a, b) => {
      const ac = a.isCompatible ? (a.isCompatible(record.exercise) ? 0 : 2) : 0;
      const bc = b.isCompatible ? (b.isCompatible(record.exercise) ? 0 : 2) : 0;
      if (ac !== bc) return ac - bc;
      const am = a.matchesExercise ? (a.matchesExercise(record.exercise) ? 0 : 1) : 0.5;
      const bm = b.matchesExercise ? (b.matchesExercise(record.exercise) ? 0 : 1) : 0.5;
      return am - bm;
    });
  }, [record.exercise]);

  const patchOverrides = useCallback(
    (partial: Partial<MotionOverrideSpec>) => {
      onUpdateOverrides({ ...overrides, ...partial });
    },
    [onUpdateOverrides, overrides]
  );

  const patchParameterCurve = useCallback(
    (key: AnimatableParamKey, pts: CurvePoint[] | undefined) => {
      const nextCurves = { ...(overrides.parameterCurves ?? {}) };
      if (!pts || pts.length < 2) {
        delete nextCurves[key];
      } else {
        nextCurves[key] = pts;
      }
      onUpdateOverrides({ ...overrides, parameterCurves: nextCurves });
    },
    [onUpdateOverrides, overrides]
  );

  const seekFromCurve = useCallback(
    (u: number) => {
      onPlayingChange(false);
      onTimelineChange(u);
    },
    [onPlayingChange, onTimelineChange]
  );

  const handleGizmoDrag = useCallback(
    (handle: GizmoHandleId, deltaX: number, deltaY: number) => {
      const clampRound = (val: number, min: number, max: number) =>
        Math.round(Math.max(min, Math.min(max, val)) * 200) / 200;

      const shiftCurve = (
        key: AnimatableParamKey,
        delta: number,
        min: number,
        max: number
      ): CurvePoint[] | undefined => {
        const pts = overrides.parameterCurves?.[key];
        if (!pts || pts.length < 2) return undefined;
        return pts.map((pt) => ({ ...pt, value: clampRound(pt.value + delta, min, max) }));
      };

      const nextCurves = { ...(overrides.parameterCurves ?? {}) };

      if (handle === 'hands') {
        const cx = shiftCurve('handOffsetX', deltaX, -0.22, 0.22);
        const cy = shiftCurve('handOffsetY', deltaY, -0.22, 0.22);
        if (cx) nextCurves.handOffsetX = cx;
        if (cy) nextCurves.handOffsetY = cy;
        onUpdateOverrides({
          ...overrides,
          handOffsetX: clampRound(overrides.handOffsetX + deltaX, -0.22, 0.22),
          handOffsetY: clampRound(overrides.handOffsetY + deltaY, -0.22, 0.22),
          parameterCurves: nextCurves,
        });
      } else if (handle === 'pelvis') {
        const ck = shiftCurve('kneeDepthOffsetM', deltaY, -0.18, 0.18);
        if (ck) nextCurves.kneeDepthOffsetM = ck;
        onUpdateOverrides({
          ...overrides,
          kneeDepthOffsetM: clampRound(overrides.kneeDepthOffsetM + deltaY, -0.18, 0.18),
          parameterCurves: nextCurves,
        });
      } else if (handle === 'feet') {
        const cf = shiftCurve('footOffsetX', deltaX, -0.18, 0.18);
        if (cf) nextCurves.footOffsetX = cf;
        onUpdateOverrides({
          ...overrides,
          footOffsetX: clampRound(overrides.footOffsetX + deltaX, -0.18, 0.18),
          parameterCurves: nextCurves,
        });
      }
    },
    [onUpdateOverrides, overrides]
  );

  // Sample 33 frames across the repetition cycle to render the synchronized biomechanical resistance & tension curve
  const resistanceCurve = useMemo(() => {
    const samples = 33;
    const pts: { u: number; tension: number; stretch: number }[] = [];
    let peakTension = -1;
    let peakU = 0.5;
    let peakStretchAtPeak = 0.5;

    for (let i = 0; i < samples; i++) {
      const u = i / (samples - 1);
      const solved = solveMotionPose3D(record.exercise, u, {
        sourcePoseId: record.sourcePoseId,
        overrides: record.overrides,
        anatomy,
      });
      const tension = Math.max(0, Math.min(1, solved.pose.telemetry.tensionFactor));
      const stretch = Math.max(0, Math.min(1, solved.pose.telemetry.stretchFactor));
      pts.push({ u, tension, stretch });
      if (tension > peakTension) {
        peakTension = tension;
        peakU = u;
        peakStretchAtPeak = stretch;
      }
    }

    const width = 600;
    const height = 44;
    const padY = 5;
    const toX = (u: number) => Number((u * width).toFixed(1));
    const toY = (v: number) => Number((height - padY - v * (height - padY * 2)).toFixed(1));

    const linePath = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.u)} ${toY(p.tension)}`)
      .join(' ');
    const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

    const profileLabel =
      peakStretchAtPeak >= 0.65
        ? 'Picco in allungamento'
        : peakStretchAtPeak <= 0.35
          ? 'Picco in accorciamento'
          : 'Picco intermedio';

    return {
      width,
      height,
      linePath,
      areaPath,
      peakX: toX(peakU),
      peakY: toY(peakTension),
      peakPct: Math.round(peakTension * 100),
      profileLabel,
    };
  }, [record.exercise, record.sourcePoseId, record.overrides, anatomy]);

  const patchTempo = (partial: Partial<MotionOverrideSpec['tempo']>) => {
    onUpdateOverrides({
      ...overrides,
      tempo: { ...overrides.tempo, ...partial },
    });
  };

  const addKeyframeAtCurrentTime = () => {
    const p = Number(timelineU.toFixed(3));
    const existing = overrides.keyframes.find((k) => Math.abs(k.p - p) < 0.02);
    if (existing) {
      setSelectedKeyframeId(existing.id);
      setInspectorTab('keyframes');
      return;
    }
    const newKf: KeyframeAdjustment = {
      id: `kf_${Date.now().toString(36)}`,
      p,
      label: `KF ${Math.round(p * 100)}%`,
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
    const nextKfs = [...overrides.keyframes, newKf].sort((a, b) => a.p - b.p);
    onUpdateOverrides({ ...overrides, keyframes: nextKfs });
    setSelectedKeyframeId(newKf.id);
    setInspectorTab('keyframes');
    onPlayingChange(false);
  };

  const updateKeyframe = (id: string, patch: Partial<KeyframeAdjustment>) => {
    const nextKfs = overrides.keyframes.map((k) => (k.id === id ? { ...k, ...patch } : k));
    onUpdateOverrides({ ...overrides, keyframes: nextKfs });
  };

  const deleteKeyframe = (id: string) => {
    const nextKfs = overrides.keyframes.filter((k) => k.id !== id);
    onUpdateOverrides({ ...overrides, keyframes: nextKfs });
    if (selectedKeyframeId === id) setSelectedKeyframeId(null);
  };

  const toggleTransparentGroup = (groupId: string) => {
    const exists = anatomy.transparentGroups.includes(groupId);
    const next = exists
      ? anatomy.transparentGroups.filter((g) => g !== groupId)
      : [...anatomy.transparentGroups, groupId];
    onUpdateAnatomy({ ...anatomy, transparentGroups: next });
  };

  const handleQuickVariant = (presetId: string) => {
    const preset = VARIANT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (preset.isCompatible && !preset.isCompatible(record.exercise)) return;
    const nextOverrides = buildVariantOverrides(preset, overrides);
    const nextEquip: EquipmentType =
      preset.equipmentOverride ??
      (nextOverrides.executionMode !== 'bilateral' &&
      (record.exercise.equipment === 'Bilanciere' ||
        record.exercise.equipment === 'Multipower (Smith)')
        ? 'Manubri'
        : record.exercise.equipment);
    // Avoid stacking identical suffixes or keeping "al Multipower" when switching away from Smith
    const cleanBaseName = sanitizeVariantName(
      record.exercise.name.replace(
        new RegExp(`\\s+—\\s+${preset.suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        ''
      ),
      nextEquip
    );

    onCreateVariant({
      name: `${cleanBaseName} — ${preset.suffix}`,
      variantLabel: preset.label,
      equipment: nextEquip,
      overrides: nextOverrides,
    });
  };

  const handleCustomVariantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customVariantName.trim();
    if (!trimmed) return;
    const clonedCurves: NonNullable<MotionOverrideSpec['parameterCurves']> = {};
    if (overrides.parameterCurves) {
      for (const [k, pts] of Object.entries(overrides.parameterCurves)) {
        if (Array.isArray(pts) && pts.length > 0) {
          clonedCurves[k as AnimatableParamKey] = pts.map((pt) => ({ ...pt }));
        }
      }
    }
    onCreateVariant({
      name: trimmed,
      variantLabel: 'Variante personalizzata',
      equipment: customVariantEquip,
      overrides: {
        ...overrides,
        tempo: { ...overrides.tempo },
        keyframes: overrides.keyframes.map((k) => ({ ...k })),
        parameterCurves: clonedCurves,
      },
    });
    setCustomVariantName('');
  };

  const currentSeconds = (timelineU * totalDur).toFixed(2);

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-[#090C12]">
      {/* Central 3D Studio Stage + Collapsible Bottom Timeline Dock */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Context Subbar (outside WebGL canvas, zero occlusion) */}
        <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-white/[0.08] bg-[#0D1119] shrink-0">
          <div className="min-w-0 flex items-center gap-3">
            <div className="relative">
              <button
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                className="flex items-center gap-2 text-left group cursor-pointer"
              >
                <h1 className="text-base font-display font-semibold text-slate-100 truncate max-w-[340px] group-hover:text-amber-400 transition-colors">
                  {record.exercise.name}
                </h1>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {pickerOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setPickerOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 top-full mt-2 w-80 max-h-96 bg-[#111722] border border-white/[0.1] rounded-lg shadow-2xl z-40 flex flex-col overflow-hidden">
                    <div className="p-2.5 border-b border-white/[0.08] space-y-1.5">
                      <input
                        type="text"
                        value={quickSearch}
                        onChange={(e) => setQuickSearch(e.target.value)}
                        placeholder={`Cerca fra ${allRecords.length} esercizi…`}
                        autoFocus
                        className="w-full px-3 py-1.5 text-xs bg-[#090C12] border border-white/[0.1] rounded-md text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                      />
                      {!quickSearch.trim() && allRecords.length > filteredQuickList.length && (
                        <div className="text-[10px] text-slate-500 px-0.5">
                          Mostrati {filteredQuickList.length} di {allRecords.length} · digita per filtrare
                        </div>
                      )}
                    </div>
                    <div className="overflow-y-auto divide-y divide-white/[0.05]">
                      {filteredQuickList.length === 0 ? (
                        <div className="px-3 py-5 text-center text-xs text-slate-500">
                          Nessun esercizio trovato per &ldquo;{quickSearch}&rdquo;
                        </div>
                      ) : (
                        filteredQuickList.map((item) => (
                          <button
                            key={item.exercise.id}
                            type="button"
                            onClick={() => {
                              onSelectRecord(item.exercise.id);
                              setPickerOpen(false);
                              setQuickSearch('');
                            }}
                            className={`w-full px-3 py-2 text-left hover:bg-white/[0.04] transition-colors cursor-pointer ${
                              item.exercise.id === record.exercise.id ? 'bg-amber-500/10' : ''
                            }`}
                          >
                            <div className="text-xs font-medium text-slate-100 truncate">
                              {item.exercise.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {item.exercise.primaryMuscle} · {item.exercise.equipment} ·{' '}
                              <span className={APPROVAL_STATUS_META[item.status].color}>
                                {APPROVAL_STATUS_META[item.status].label}
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
              <span>{record.exercise.primaryMuscle}</span>
              <span aria-hidden="true">·</span>
              <span>{record.exercise.equipment}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">v{record.version}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${statusMeta.color}`}>{statusMeta.label}</span>
              {record.variantLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">{record.variantLabel}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasUnsavedChanges && onSaveChanges && (
              <>
                <button
                  type="button"
                  onClick={handleSaveClick}
                  title="Salva le modifiche su questo esercizio (non crea duplicati)"
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-500 text-[#090C12] hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salva</span>
                </button>
                {onDiscardChanges && (
                  <button
                    type="button"
                    onClick={onDiscardChanges}
                    title="Scarta le modifiche temporanee non salvate"
                    className="px-2 py-1.5 text-xs font-medium rounded-md border border-white/[0.1] text-slate-300 hover:text-rose-300 hover:border-rose-500/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Scarta</span>
                  </button>
                )}
              </>
            )}

            {!hasUnsavedChanges && justSaved && (
              <span className="px-2 py-1 text-xs font-medium text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <Check className="w-3.5 h-3.5" />
                <span>Salvato</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setEnableGizmos((v) => !v)}
              title="Trascina direttamente mani, bacino e piedi nella scena 3D"
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                enableGizmos
                  ? 'bg-[#161E2E] border-amber-500/60 text-amber-300'
                  : 'bg-transparent border-white/[0.1] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Move3d className="w-3.5 h-3.5" />
              <span>Gizmo 3D</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFramingGuide((v) => !v)}
              title="Mostra riquadro di inquadratura 1:1 GymEngine (480×480)"
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                showFramingGuide
                  ? 'bg-[#161E2E] border-amber-500/60 text-amber-300'
                  : 'bg-transparent border-white/[0.1] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Scan className="w-3.5 h-3.5" />
              <span>1:1</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBeforeGhost((v) => !v)}
              title="Confronta la posa modificata con lo scheletro originale (Ghost)"
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                showBeforeGhost
                  ? 'bg-[#161E2E] border-sky-400/60 text-sky-300'
                  : 'bg-transparent border-white/[0.1] text-slate-400 hover:text-slate-200'
              }`}
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span>Prima/Dopo</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTrajectory((v) => !v)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                showTrajectory
                  ? 'bg-[#161E2E] border-amber-500/40 text-amber-300'
                  : 'bg-transparent border-white/[0.1] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Traiettoria</span>
            </button>

            <button
              type="button"
              onClick={onNavigateToQuality}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-white/[0.1] text-slate-300 hover:text-white hover:border-white/[0.2] transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Verifica QA</span>
            </button>

            <button
              type="button"
              onClick={onNavigateToExport}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#161E2E] border border-white/[0.12] text-slate-100 hover:border-amber-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>Esporta</span>
            </button>

            <button
              type="button"
              onClick={() => setCinemaMode((v) => !v)}
              title={cinemaMode ? 'Mostra pannello laterale' : 'Modalità Cinema a schermo intero'}
              className="p-1.5 rounded-md border border-white/[0.1] text-slate-300 hover:text-white hover:border-white/[0.2] transition-colors cursor-pointer"
            >
              {cinemaMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Unobstructed 3D Viewport */}
        <div className="relative flex-1 min-h-0">
          <MotionViewport3D
            record={record}
            anatomy={anatomy}
            cameraPreset={cameraPreset}
            cameraResetNonce={cameraResetNonce}
            playing={playing}
            playbackSpeed={playbackSpeed}
            timelineU={timelineU}
            showTrajectory={showTrajectory}
            showFramingGuide={showFramingGuide}
            showBeforeGhost={showBeforeGhost}
            enableGizmos={enableGizmos}
            highlightedGroup={highlightedGroup}
            onSelectMuscleGroup={(groupId, label) => {
              setHighlightedGroup(groupId);
              setHighlightedLabel(label);
            }}
            onGizmoDrag={handleGizmoDrag}
            onTimelineChange={onTimelineChange}
            onTelemetryChange={setTelemetry}
          />

          {/* Discreet corner biomechanical telemetry readout (non-occluding, no blur) */}
          <div className="pointer-events-none absolute top-3 left-4 flex items-center gap-3 text-[11px] font-mono-tabular text-slate-300 bg-[#0D1119]/90 border border-white/[0.08] px-3 py-1.5 rounded-md">
            <span className="text-amber-400 font-medium">{PHASE_LABELS[telemetry.phase]}</span>
            <span className="text-slate-600">/</span>
            <span>Angolo {telemetry.primaryAngleDeg}°</span>
            <span className="text-slate-600">/</span>
            <span>Tensione {telemetry.tensionPct}%</span>
            {highlightedLabel && (
              <>
                <span className="text-slate-600">/</span>
                <span className="text-sky-300">Focus: {highlightedLabel}</span>
              </>
            )}
          </div>

          {/* Discreet camera presets strip (bottom-right of canvas, zero blur) */}
          <div className="absolute bottom-3 right-4 flex items-center gap-1 bg-[#0D1119]/92 border border-white/[0.08] p-1 rounded-md">
            <Camera className="w-3.5 h-3.5 text-slate-400 mx-1.5 shrink-0" />
            {CAMERA_PRESETS.map((cp) => (
              <button
                key={cp.id}
                type="button"
                onClick={() => {
                  setCameraPreset(cp.id);
                  setCameraResetNonce((n) => n + 1);
                }}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cameraPreset === cp.id
                    ? 'bg-amber-500 text-[#090C12]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {cp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Collapsible Bottom Biomechanical Timeline Dock */}
        <div className="border-t border-white/[0.08] bg-[#0D1119] shrink-0">
          <div className="flex items-center justify-between gap-4 px-5 py-2.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onPlayingChange(!playing)}
                className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-amber-500 text-[#090C12] hover:bg-amber-400 transition-colors cursor-pointer shrink-0"
                aria-label={playing ? 'Pausa animazione' : 'Riproduci animazione'}
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>

              <div className="flex items-center gap-1 bg-[#141B27] p-0.5 rounded-md border border-white/[0.06]">
                {[0.25, 0.5, 1, 1.5].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setPlaybackSpeed(sp)}
                    className={`px-2 py-1 text-[11px] font-mono-tabular rounded transition-colors cursor-pointer whitespace-nowrap ${
                      playbackSpeed === sp
                        ? 'bg-[#222C3F] text-amber-300 font-medium'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>

              <span className="font-mono-tabular text-xs text-slate-300 ml-1 whitespace-nowrap">
                {currentSeconds}s <span className="text-slate-500">/ {totalDur.toFixed(2)}s</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addKeyframeAtCurrentTime}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#161E2E] border border-white/[0.1] text-slate-200 hover:border-amber-500/50 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Fotogramma chiave</span>
              </button>

              {hasChanges && (
                <button
                  type="button"
                  onClick={onResetOverrides}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-400 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ripristina</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setTimelineExpanded((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {timelineExpanded ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Comprimi</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Timeline</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {timelineExpanded && (
            <div className="px-5 pb-3.5 pt-0.5 space-y-2">
              {/* 4-Phase Tempo Visual Bar + Keyframe Markers */}
              <div className="relative h-7 rounded-md bg-[#131926] border border-white/[0.08] overflow-visible">
                {/* Phase Segments */}
                <div className="absolute inset-0 flex rounded-md overflow-hidden opacity-80">
                  <div
                    style={{ width: `${tempoInfo.boundaries.eccEnd * 100}%` }}
                    className="h-full bg-amber-500/25 border-r border-white/10 flex items-center justify-center text-[10px] font-medium text-amber-200 truncate px-1"
                  >
                    Eccentrica ({overrides.tempo.eccentricSec.toFixed(1)}s)
                  </div>
                  {overrides.tempo.bottomPauseSec > 0 && (
                    <div
                      style={{
                        width: `${(tempoInfo.boundaries.botEnd - tempoInfo.boundaries.eccEnd) * 100}%`,
                      }}
                      className="h-full bg-rose-500/30 border-r border-white/10 flex items-center justify-center text-[10px] font-medium text-rose-200 truncate px-1"
                    >
                      Fermo
                    </div>
                  )}
                  <div
                    style={{
                      width: `${(tempoInfo.boundaries.conEnd - tempoInfo.boundaries.botEnd) * 100}%`,
                    }}
                    className="h-full bg-sky-500/25 border-r border-white/10 flex items-center justify-center text-[10px] font-medium text-sky-200 truncate px-1"
                  >
                    Concentrica ({overrides.tempo.concentricSec.toFixed(1)}s)
                  </div>
                  {overrides.tempo.topPauseSec > 0 && (
                    <div
                      style={{ width: `${(1 - tempoInfo.boundaries.conEnd) * 100}%` }}
                      className="h-full bg-emerald-500/25 flex items-center justify-center text-[10px] font-medium text-emerald-200 truncate px-1"
                    >
                      Top
                    </div>
                  )}
                </div>

                {/* Keyframe Diamond Pins */}
                {overrides.keyframes.map((kf) => (
                  <button
                    key={kf.id}
                    type="button"
                    onClick={() => {
                      onPlayingChange(false);
                      onTimelineChange(kf.p);
                      setSelectedKeyframeId(kf.id);
                      setInspectorTab('keyframes');
                    }}
                    style={{ left: `${kf.p * 100}%` }}
                    title={`${kf.label} (${Math.round(kf.p * 100)}%)`}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-45 border cursor-pointer z-20 transition-transform hover:scale-125 ${
                      selectedKeyframeId === kf.id
                        ? 'bg-amber-400 border-white'
                        : 'bg-[#090C12] border-amber-400'
                    }`}
                  />
                ))}

                {/* Interactive Range Scrubber */}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.002}
                  value={timelineU}
                  onChange={(e) => {
                    onPlayingChange(false);
                    onTimelineChange(parseFloat(e.target.value));
                  }}
                  aria-label="Posizione fotogramma timeline"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
                />

                {/* Crisp Playhead Line */}
                <div
                  style={{ left: `${timelineU * 100}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400 z-10"
                />
              </div>

              {/* Synchronized Resistance & Tension Profile Curve */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>
                    Profilo di tensione:{' '}
                    <span className="text-amber-300 font-medium">
                      {resistanceCurve.profileLabel}
                    </span>
                  </span>
                  <span className="font-mono-tabular">
                    Picco {resistanceCurve.peakPct}% · Attuale {telemetry.tensionPct}%
                  </span>
                </div>
                <div className="relative h-11 rounded-md bg-[#0B0F17] border border-white/[0.06] overflow-hidden">
                  <svg
                    viewBox={`0 0 ${resistanceCurve.width} ${resistanceCurve.height}`}
                    preserveAspectRatio="none"
                    className="w-full h-full block"
                  >
                    <defs>
                      <linearGradient id="fmTensionGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.34" />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <line
                      x1="0"
                      y1={resistanceCurve.height / 2}
                      x2={resistanceCurve.width}
                      y2={resistanceCurve.height / 2}
                      stroke="rgba(148,163,184,0.12)"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                    <path d={resistanceCurve.areaPath} fill="url(#fmTensionGrad)" />
                    <path
                      d={resistanceCurve.linePath}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="1.8"
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle
                      cx={resistanceCurve.peakX}
                      cy={resistanceCurve.peakY}
                      r="3"
                      fill="#FCD34D"
                    />
                  </svg>
                  <div
                    style={{ left: `${timelineU * 100}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-300/90"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500">
                <span>0% Inizio</span>
                <span>25% Discesa</span>
                <span>50% Massimo allungamento</span>
                <span>75% Risalita</span>
                <span>100% Chiusura</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Docked Biomechanical Inspector (side-by-side, hidden in Cinema mode) */}
      {!cinemaMode && (
        <aside className="w-[380px] xl:w-[410px] shrink-0 border-l border-white/[0.08] bg-[#0E131D] flex flex-col min-h-0">
          {/* Inspector Segmented Tabs */}
          <div className="p-3 border-b border-white/[0.08] shrink-0">
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#090C12] rounded-lg border border-white/[0.06]">
              {(
                [
                  { id: 'motion', label: 'Movimento', icon: SlidersHorizontal },
                  { id: 'keyframes', label: 'Chiave', icon: Activity },
                  { id: 'anatomy', label: 'Anatomia', icon: User },
                  { id: 'variants', label: 'Varianti', icon: CopyPlus },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInspectorTab(id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    inspectorTab === id
                      ? 'bg-[#192234] text-amber-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable Tab Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {inspectorTab === 'motion' && (
              <>
                {/* Execution Mode */}
                <section className="space-y-2.5">
                  <h2 className="text-xs font-semibold text-slate-200">Modalità di esecuzione</h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {EXECUTION_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => patchOverrides({ executionMode: m.id })}
                        className={`py-2 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                          overrides.executionMode === m.id
                            ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                            : 'bg-[#131926] border-white/[0.07] text-slate-300 hover:border-white/[0.16]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* ROM & Start/End Positions */}
                <section className="space-y-3.5 pt-4 border-t border-white/[0.06]">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Posizioni di partenza, arrivo e ampiezza
                  </h2>
                  <SliderRow
                    label="Posizione di partenza"
                    valueText={`${Math.round(overrides.startProgress * 100)}%`}
                    min={0}
                    max={0.45}
                    step={0.01}
                    value={overrides.startProgress}
                    onChange={(v) => patchOverrides({ startProgress: v })}
                  />
                  <SliderRow
                    label="Posizione di arrivo"
                    valueText={`${Math.round(overrides.endProgress * 100)}%`}
                    min={0.55}
                    max={1}
                    step={0.01}
                    value={overrides.endProgress}
                    onChange={(v) => patchOverrides({ endProgress: v })}
                  />
                  <SliderRow
                    label="Ampiezza movimento (ROM)"
                    valueText={`${Math.round(overrides.romScale * 100)}%`}
                    min={0.45}
                    max={1.25}
                    step={0.01}
                    value={overrides.romScale}
                    onChange={(v) => patchOverrides({ romScale: v })}
                  />
                </section>

                {/* Joint Angles & Trajectories */}
                <section className="space-y-3.5 pt-4 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold text-slate-200">
                      Angoli articolari e traiettoria
                    </h2>
                    <span className="text-[10px] text-slate-500">
                      Premi <strong className="text-slate-300">Punti</strong> per curve multi-fase
                    </span>
                  </div>
                  <MultiPointSliderRow
                    label="Inclinazione busto"
                    min={-30}
                    max={30}
                    step={1}
                    value={overrides.torsoLeanOffsetDeg}
                    points={overrides.parameterCurves?.torsoLeanOffsetDeg}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    onChangeValue={(v) => patchOverrides({ torsoLeanOffsetDeg: v })}
                    onChangePoints={(pts) => patchParameterCurve('torsoLeanOffsetDeg', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Angolo spalla / arco"
                    min={-30}
                    max={30}
                    step={1}
                    value={overrides.shoulderAngleOffsetDeg}
                    points={overrides.parameterCurves?.shoulderAngleOffsetDeg}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    onChangeValue={(v) => patchOverrides({ shoulderAngleOffsetDeg: v })}
                    onChangePoints={(pts) => patchParameterCurve('shoulderAngleOffsetDeg', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Apertura gomiti (flare)"
                    min={-30}
                    max={30}
                    step={1}
                    value={overrides.elbowFlareOffsetDeg}
                    points={overrides.parameterCurves?.elbowFlareOffsetDeg}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    onChangeValue={(v) => patchOverrides({ elbowFlareOffsetDeg: v })}
                    onChangePoints={(pts) => patchParameterCurve('elbowFlareOffsetDeg', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Cerniera d'anca"
                    min={-25}
                    max={25}
                    step={1}
                    value={overrides.hipHingeOffsetDeg}
                    points={overrides.parameterCurves?.hipHingeOffsetDeg}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`}
                    onChangeValue={(v) => patchOverrides({ hipHingeOffsetDeg: v })}
                    onChangePoints={(pts) => patchParameterCurve('hipHingeOffsetDeg', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Profondità bacino / ginocchia"
                    min={-0.18}
                    max={0.18}
                    step={0.01}
                    value={overrides.kneeDepthOffsetM}
                    points={overrides.parameterCurves?.kneeDepthOffsetM}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} cm`}
                    onChangeValue={(v) => patchOverrides({ kneeDepthOffsetM: v })}
                    onChangePoints={(pts) => patchParameterCurve('kneeDepthOffsetM', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                </section>

                {/* Spinal Curvature: Lumbar Arch & Sternum Closure (Crunch Flexion) */}
                <section className="space-y-3.5 pt-4 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold text-slate-200">
                      Colonna vertebrale e sterno
                    </h2>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const nextCurves = { ...(overrides.parameterCurves ?? {}) };
                          delete nextCurves.lumbarArchOffsetM;
                          delete nextCurves.sternumClosureM;
                          patchOverrides({
                            lumbarArchOffsetM: 0,
                            sternumClosureM: 0,
                            parameterCurves: nextCurves,
                          });
                        }}
                        className="px-2 py-0.5 text-[10px] rounded border border-white/[0.08] bg-[#131926] text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        Neutro
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextCurves = { ...(overrides.parameterCurves ?? {}) };
                          delete nextCurves.lumbarArchOffsetM;
                          delete nextCurves.sternumClosureM;
                          patchOverrides({
                            lumbarArchOffsetM: 0.06,
                            sternumClosureM: -0.03,
                            parameterCurves: nextCurves,
                          });
                        }}
                        className="px-2 py-0.5 text-[10px] rounded border border-white/[0.08] bg-[#131926] text-slate-300 hover:border-amber-500/50 hover:text-amber-300 cursor-pointer"
                      >
                        Arco Panca
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextCurves = {
                            ...(overrides.parameterCurves ?? {}),
                            lumbarArchOffsetM: [
                              { id: 'cr_l_0', p: 0, value: 0, label: 'Inizio' },
                              { id: 'cr_l_50', p: 0.5, value: -0.04, label: 'Centrale' },
                              { id: 'cr_l_100', p: 1, value: 0, label: 'Fine' },
                            ],
                            sternumClosureM: [
                              { id: 'cr_s_0', p: 0, value: 0, label: 'Inizio' },
                              { id: 'cr_s_50', p: 0.5, value: 0.12, label: 'Centrale' },
                              { id: 'cr_s_100', p: 1, value: 0, label: 'Fine' },
                            ],
                          };
                          patchOverrides({
                            lumbarArchOffsetM: 0,
                            sternumClosureM: 0,
                            parameterCurves: nextCurves,
                          });
                          setSpineCurveExpandNonce((n) => n + 1);
                        }}
                        title="Imposta curva 3 punti (0% neutro → 50% chiusura crunch → 100% neutro)"
                        className="px-2 py-0.5 text-[10px] rounded border border-white/[0.08] bg-[#131926] text-slate-300 hover:border-amber-500/50 hover:text-amber-300 cursor-pointer"
                      >
                        Crunch 3pt
                      </button>
                    </div>
                  </div>
                  <MultiPointSliderRow
                    label="Arco lombare (lordosi / retroversione)"
                    min={-0.1}
                    max={0.1}
                    step={0.01}
                    value={overrides.lumbarArchOffsetM ?? 0}
                    points={overrides.parameterCurves?.lumbarArchOffsetM}
                    timelineU={timelineU}
                    forceExpandNonce={spineCurveExpandNonce}
                    formatValue={(v) =>
                      Math.abs(v) < 0.005
                        ? '0 cm (Neutro)'
                        : `${v > 0 ? '+' : ''}${Math.round(v * 100)} cm (${v > 0 ? 'Arco' : 'Retrovers.'})`
                    }
                    onChangeValue={(v) => patchOverrides({ lumbarArchOffsetM: v })}
                    onChangePoints={(pts) => patchParameterCurve('lumbarArchOffsetM', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Chiusura sterno (flessione toracica)"
                    min={-0.08}
                    max={0.16}
                    step={0.01}
                    value={overrides.sternumClosureM ?? 0}
                    points={overrides.parameterCurves?.sternumClosureM}
                    timelineU={timelineU}
                    forceExpandNonce={spineCurveExpandNonce}
                    formatValue={(v) =>
                      Math.abs(v) < 0.005
                        ? '0 cm (Neutro)'
                        : `${v > 0 ? '+' : ''}${Math.round(v * 100)} cm (${v > 0 ? 'Chiusura' : 'Apertura'})`
                    }
                    onChangeValue={(v) => patchOverrides({ sternumClosureM: v })}
                    onChangePoints={(pts) => patchParameterCurve('sternumClosureM', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                </section>

                {/* Hands, Grip & Feet */}
                <section className="space-y-3.5 pt-4 border-t border-white/[0.06]">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Presa, mani e appoggio piedi
                  </h2>
                  <MultiPointSliderRow
                    label="Larghezza presa"
                    min={-0.2}
                    max={0.24}
                    step={0.01}
                    value={overrides.gripWidthDeltaM}
                    points={overrides.parameterCurves?.gripWidthDeltaM}
                    timelineU={timelineU}
                    formatValue={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)} cm`}
                    onChangeValue={(v) => patchOverrides({ gripWidthDeltaM: v })}
                    onChangePoints={(pts) => patchParameterCurve('gripWidthDeltaM', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Offset mani anteriore (X)"
                    min={-0.22}
                    max={0.22}
                    step={0.01}
                    value={overrides.handOffsetX}
                    points={overrides.parameterCurves?.handOffsetX}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} cm`}
                    onChangeValue={(v) => patchOverrides({ handOffsetX: v })}
                    onChangePoints={(pts) => patchParameterCurve('handOffsetX', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Offset mani verticale (Y)"
                    min={-0.22}
                    max={0.22}
                    step={0.01}
                    value={overrides.handOffsetY}
                    points={overrides.parameterCurves?.handOffsetY}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} cm`}
                    onChangeValue={(v) => patchOverrides({ handOffsetY: v })}
                    onChangePoints={(pts) => patchParameterCurve('handOffsetY', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Larghezza stance piedi"
                    min={-0.14}
                    max={0.2}
                    step={0.01}
                    value={overrides.footStanceDeltaM}
                    points={overrides.parameterCurves?.footStanceDeltaM}
                    timelineU={timelineU}
                    formatValue={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)} cm`}
                    onChangeValue={(v) => patchOverrides({ footStanceDeltaM: v })}
                    onChangePoints={(pts) => patchParameterCurve('footStanceDeltaM', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                  <MultiPointSliderRow
                    label="Posizione piedi (X)"
                    min={-0.18}
                    max={0.18}
                    step={0.01}
                    value={overrides.footOffsetX}
                    points={overrides.parameterCurves?.footOffsetX}
                    timelineU={timelineU}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} cm`}
                    onChangeValue={(v) => patchOverrides({ footOffsetX: v })}
                    onChangePoints={(pts) => patchParameterCurve('footOffsetX', pts)}
                    onSeekTimeline={seekFromCurve}
                  />
                </section>

                {/* Bench & Cable Setup */}
                <section className="space-y-3.5 pt-4 border-t border-white/[0.06]">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Panca, cavi e carrucole
                  </h2>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">Inclinazione panca</span>
                      <span className="font-mono-tabular text-slate-200">
                        {overrides.benchInclineDeg === null ? 'Auto' : `${overrides.benchInclineDeg}°`}
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {BENCH_QUICK_ANGLES.map((a) => (
                        <button
                          key={a.label}
                          type="button"
                          onClick={() => patchOverrides({ benchInclineDeg: a.value })}
                          className={`py-1.5 text-[11px] font-mono-tabular rounded border transition-colors cursor-pointer ${
                            overrides.benchInclineDeg === a.value
                              ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                              : 'bg-[#131926] border-white/[0.07] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <SliderRow
                    label="Altezza carrucola cavi"
                    valueText={`${overrides.cablePulleyYOffset >= 0 ? '+' : ''}${Math.round(overrides.cablePulleyYOffset * 100)} cm`}
                    min={-0.6}
                    max={0.6}
                    step={0.02}
                    value={overrides.cablePulleyYOffset}
                    onChange={(v) => patchOverrides({ cablePulleyYOffset: v })}
                  />
                  <SliderRow
                    label="Distanza torre cavi (X)"
                    valueText={`${overrides.cableTowerXOffset >= 0 ? '+' : ''}${Math.round(overrides.cableTowerXOffset * 100)} cm`}
                    min={-0.45}
                    max={0.45}
                    step={0.02}
                    value={overrides.cableTowerXOffset}
                    onChange={(v) => patchOverrides({ cableTowerXOffset: v })}
                  />
                </section>

                {/* 4-Phase Tempo */}
                <section className="space-y-3.5 pt-4 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-slate-200">
                      Durata delle 4 fasi (Tempo)
                    </h2>
                    <span className="font-mono-tabular text-[11px] text-amber-400">
                      {overrides.tempo.eccentricSec.toFixed(1)}-{overrides.tempo.bottomPauseSec.toFixed(1)}-
                      {overrides.tempo.concentricSec.toFixed(1)}-{overrides.tempo.topPauseSec.toFixed(1)}
                    </span>
                  </div>
                  <SliderRow
                    label="1. Fase eccentrica"
                    valueText={`${overrides.tempo.eccentricSec.toFixed(1)} s`}
                    min={0.4}
                    max={5.0}
                    step={0.1}
                    value={overrides.tempo.eccentricSec}
                    onChange={(v) => patchTempo({ eccentricSec: v })}
                  />
                  <SliderRow
                    label="2. Fermo in allungamento"
                    valueText={`${overrides.tempo.bottomPauseSec.toFixed(1)} s`}
                    min={0}
                    max={3.0}
                    step={0.1}
                    value={overrides.tempo.bottomPauseSec}
                    onChange={(v) => patchTempo({ bottomPauseSec: v })}
                  />
                  <SliderRow
                    label="3. Fase concentrica"
                    valueText={`${overrides.tempo.concentricSec.toFixed(1)} s`}
                    min={0.4}
                    max={4.0}
                    step={0.1}
                    value={overrides.tempo.concentricSec}
                    onChange={(v) => patchTempo({ concentricSec: v })}
                  />
                  <SliderRow
                    label="4. Fermo in chiusura"
                    valueText={`${overrides.tempo.topPauseSec.toFixed(1)} s`}
                    min={0}
                    max={2.5}
                    step={0.1}
                    value={overrides.tempo.topPauseSec}
                    onChange={(v) => patchTempo({ topPauseSec: v })}
                  />
                </section>
              </>
            )}

            {inspectorTab === 'keyframes' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">Fotogrammi chiave</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Correggi la postura in punti precisi del ciclo con interpolazione fluida.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addKeyframeAtCurrentTime}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-amber-500 text-[#090C12] hover:bg-amber-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Aggiungi</span>
                  </button>
                </div>

                {overrides.keyframes.length === 0 ? (
                  <div className="p-4 rounded-lg bg-[#131926] border border-white/[0.07] text-xs text-slate-400 space-y-2">
                    <p>Nessun fotogramma chiave personalizzato.</p>
                    <p>
                      Sposta il cursore sulla timeline nel punto da correggere e premi{' '}
                      <strong className="text-slate-200">Aggiungi</strong> per creare un fotogramma
                      chiave modificabile.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {overrides.keyframes.map((kf) => (
                      <div
                        key={kf.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md border transition-colors ${
                          selectedKeyframeId === kf.id
                            ? 'bg-amber-500/12 border-amber-500/50'
                            : 'bg-[#131926] border-white/[0.07]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onPlayingChange(false);
                            onTimelineChange(kf.p);
                            setSelectedKeyframeId(kf.id);
                          }}
                          className="flex-1 text-left cursor-pointer"
                        >
                          <div className="text-xs font-medium text-slate-100">{kf.label}</div>
                          <div className="text-[11px] font-mono-tabular text-slate-400">
                            Ciclo {Math.round(kf.p * 100)}% · {(kf.p * totalDur).toFixed(2)}s
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteKeyframe(kf.id)}
                          aria-label="Elimina fotogramma chiave"
                          className="p-1.5 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {selectedKeyframe && (
                  <div className="space-y-3.5 pt-4 border-t border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-amber-300">
                        Modifica {selectedKeyframe.label} ({Math.round(selectedKeyframe.p * 100)}%)
                      </h3>
                      <span className="text-[11px] font-mono-tabular text-slate-400">
                        {(selectedKeyframe.p * totalDur).toFixed(2)}s
                      </span>
                    </div>
                    <SliderRow
                      label="Altezza bacino"
                      valueText={`${Math.round(selectedKeyframe.pelvisYOffset * 100)} cm`}
                      min={-0.2}
                      max={0.2}
                      step={0.01}
                      value={selectedKeyframe.pelvisYOffset}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { pelvisYOffset: v })}
                    />
                    <SliderRow
                      label="Inclinazione busto"
                      valueText={`${selectedKeyframe.torsoLeanDeg}°`}
                      min={-30}
                      max={30}
                      step={1}
                      value={selectedKeyframe.torsoLeanDeg}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { torsoLeanDeg: v })}
                    />
                    <SliderRow
                      label="Arco lombare"
                      valueText={`${(selectedKeyframe.lumbarArchDelta ?? 0) > 0 ? '+' : ''}${Math.round((selectedKeyframe.lumbarArchDelta ?? 0) * 100)} cm`}
                      min={-0.1}
                      max={0.1}
                      step={0.01}
                      value={selectedKeyframe.lumbarArchDelta ?? 0}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { lumbarArchDelta: v })}
                    />
                    <SliderRow
                      label="Chiusura sterno (crunch)"
                      valueText={`${(selectedKeyframe.sternumClosureDelta ?? 0) > 0 ? '+' : ''}${Math.round((selectedKeyframe.sternumClosureDelta ?? 0) * 100)} cm`}
                      min={-0.08}
                      max={0.16}
                      step={0.01}
                      value={selectedKeyframe.sternumClosureDelta ?? 0}
                      onChange={(v) =>
                        updateKeyframe(selectedKeyframe.id, { sternumClosureDelta: v })
                      }
                    />
                    <SliderRow
                      label="Mani X (avanti/indietro)"
                      valueText={`${Math.round(selectedKeyframe.handOffsetX * 100)} cm`}
                      min={-0.22}
                      max={0.22}
                      step={0.01}
                      value={selectedKeyframe.handOffsetX}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { handOffsetX: v })}
                    />
                    <SliderRow
                      label="Mani Y (alto/basso)"
                      valueText={`${Math.round(selectedKeyframe.handOffsetY * 100)} cm`}
                      min={-0.22}
                      max={0.22}
                      step={0.01}
                      value={selectedKeyframe.handOffsetY}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { handOffsetY: v })}
                    />
                    <SliderRow
                      label="Larghezza presa"
                      valueText={`${Math.round(selectedKeyframe.gripWidthDelta * 100)} cm`}
                      min={-0.18}
                      max={0.18}
                      step={0.01}
                      value={selectedKeyframe.gripWidthDelta}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { gripWidthDelta: v })}
                    />
                    <SliderRow
                      label="Apertura gomiti"
                      valueText={`${selectedKeyframe.elbowFlareDeg}°`}
                      min={-25}
                      max={25}
                      step={1}
                      value={selectedKeyframe.elbowFlareDeg}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { elbowFlareDeg: v })}
                    />
                    <SliderRow
                      label="Avanzamento ginocchia"
                      valueText={`${Math.round(selectedKeyframe.kneeFlexDelta * 100)} cm`}
                      min={-0.14}
                      max={0.14}
                      step={0.01}
                      value={selectedKeyframe.kneeFlexDelta}
                      onChange={(v) => updateKeyframe(selectedKeyframe.id, { kneeFlexDelta: v })}
                    />
                  </div>
                )}
              </div>
            )}

            {inspectorTab === 'anatomy' && (
              <div className="space-y-6">
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-slate-200">Modello corporeo</h2>
                    <button
                      type="button"
                      onClick={() => onUpdateAnatomy({ ...DEFAULT_ANATOMY_CONFIG })}
                      className="text-[11px] text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                    >
                      Ripristina standard
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'male', label: 'Modello Maschile' },
                        { id: 'female', label: 'Modello Femminile' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateAnatomy({ ...anatomy, sex: opt.id })}
                        className={`py-2 px-3 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          anatomy.sex === opt.id
                            ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                            : 'bg-[#131926] border-white/[0.07] text-slate-300 hover:border-white/[0.16]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-3.5 pt-4 border-t border-white/[0.06]">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Statura e proporzioni antropometriche
                  </h2>
                  <SliderRow
                    label="Altezza modello"
                    valueText={`${Math.round(172 * anatomy.heightScale)} cm`}
                    min={0.88}
                    max={1.14}
                    step={0.01}
                    value={anatomy.heightScale}
                    onChange={(v) => onUpdateAnatomy({ ...anatomy, heightScale: v })}
                  />
                  <SliderRow
                    label="Lunghezza femore"
                    valueText={`${Math.round(anatomy.femurRatio * 100)}%`}
                    min={0.85}
                    max={1.18}
                    step={0.01}
                    value={anatomy.femurRatio}
                    onChange={(v) => onUpdateAnatomy({ ...anatomy, femurRatio: v })}
                  />
                  <SliderRow
                    label="Lunghezza tibia"
                    valueText={`${Math.round(anatomy.tibiaRatio * 100)}%`}
                    min={0.85}
                    max={1.18}
                    step={0.01}
                    value={anatomy.tibiaRatio}
                    onChange={(v) => onUpdateAnatomy({ ...anatomy, tibiaRatio: v })}
                  />
                  <SliderRow
                    label="Lunghezza omero"
                    valueText={`${Math.round(anatomy.humerusRatio * 100)}%`}
                    min={0.85}
                    max={1.18}
                    step={0.01}
                    value={anatomy.humerusRatio}
                    onChange={(v) => onUpdateAnatomy({ ...anatomy, humerusRatio: v })}
                  />
                  <SliderRow
                    label="Lunghezza avambraccio"
                    valueText={`${Math.round(anatomy.forearmRatio * 100)}%`}
                    min={0.85}
                    max={1.18}
                    step={0.01}
                    value={anatomy.forearmRatio}
                    onChange={(v) => onUpdateAnatomy({ ...anatomy, forearmRatio: v })}
                  />
                </section>

                <section className="space-y-2.5 pt-4 border-t border-white/[0.06]">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Modalità di visualizzazione
                  </h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {VIEW_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateAnatomy({ ...anatomy, displayMode: m.id })}
                        className={`py-2 px-3 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                          anatomy.displayMode === m.id
                            ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                            : 'bg-[#131926] border-white/[0.07] text-slate-300 hover:border-white/[0.16]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5 pt-4 border-t border-white/[0.06]">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Evidenziazione muscoli e attrezzatura
                  </h2>
                  <div className="space-y-1.5">
                    {[
                      {
                        label: `Muscoli principali (${record.exercise.primaryMuscle})`,
                        active: anatomy.showPrimaryMuscles,
                        swatch: 'bg-amber-500',
                        toggle: () =>
                          onUpdateAnatomy({
                            ...anatomy,
                            showPrimaryMuscles: !anatomy.showPrimaryMuscles,
                          }),
                      },
                      {
                        label: `Muscoli secondari (${record.exercise.secondaryMuscles.join(', ') || 'Nessuno'})`,
                        active: anatomy.showSecondaryMuscles,
                        swatch: 'bg-sky-400',
                        toggle: () =>
                          onUpdateAnatomy({
                            ...anatomy,
                            showSecondaryMuscles: !anatomy.showSecondaryMuscles,
                          }),
                      },
                      {
                        label: 'Mostra attrezzatura 3D',
                        active: anatomy.showEquipment,
                        swatch: 'bg-slate-400',
                        toggle: () =>
                          onUpdateAnatomy({ ...anatomy, showEquipment: !anatomy.showEquipment }),
                      },
                    ].map((row) => (
                      <button
                        key={row.label}
                        type="button"
                        onClick={row.toggle}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#131926] border border-white/[0.07] hover:border-white/[0.15] text-xs transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 text-slate-200 truncate">
                          <span className={`w-2 h-2 rounded-sm shrink-0 ${row.swatch}`} />
                          <span className="truncate">{row.label}</span>
                        </span>
                        {row.active ? (
                          <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5 pt-4 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-slate-200">
                      Trasparenza selettiva distretti
                    </h2>
                    {anatomy.transparentGroups.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdateAnatomy({ ...anatomy, transparentGroups: [] })}
                        className="text-[11px] text-amber-400 hover:underline cursor-pointer"
                      >
                        Ripristina
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Rendi trasparenti i muscoli che coprono articolazioni o traiettorie profonde.
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TRANSPARENCY_DISTRICTS.map((d) => {
                      const active = anatomy.transparentGroups.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => toggleTransparentGroup(d.id)}
                          className={`py-1.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer truncate ${
                            active
                              ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                              : 'bg-[#131926] border-white/[0.07] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {inspectorTab === 'variants' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-slate-100">Generatore di varianti</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Genera una nuova variante da{' '}
                    <span className="text-slate-200 font-medium">{record.exercise.name}</span>. Ogni
                    variante nasce in stato <span className="text-slate-200">Bozza</span> e richiede
                    verifica prima della pubblicazione.
                  </p>
                  {record.parentExerciseId && onDeleteVariant && (
                    <button
                      type="button"
                      onClick={() => onDeleteVariant(record.exercise.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-md border border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Elimina questa variante personalizzata</span>
                    </button>
                  )}
                </div>

                {/* One-click biomechanical variant presets */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-300">Preset rapidi</div>
                  <div className="space-y-2">
                    {sortedPresets.map((preset) => {
                      const compatible = !preset.isCompatible || preset.isCompatible(record.exercise);
                      return (
                        <div
                          key={preset.id}
                          className={`p-3 rounded-lg bg-[#131926] border transition-colors flex items-start justify-between gap-3 ${
                            compatible
                              ? 'border-white/[0.07] hover:border-amber-500/40'
                              : 'border-white/[0.04] opacity-55'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-100">{preset.label}</div>
                            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                              {compatible
                                ? preset.description
                                : (preset.incompatibleReason ?? preset.description)}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={!compatible}
                            onClick={() => handleQuickVariant(preset.id)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold rounded bg-amber-500 text-[#090C12] hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Crea
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Custom variant from current editor state */}
                <form
                  onSubmit={handleCustomVariantSubmit}
                  className="space-y-3 pt-4 border-t border-white/[0.08]"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-200">
                      Duplica come nuova variante
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Per salvare invece le modifiche sull’esercizio attuale senza duplicarlo usa il pulsante Salva in alto.
                    </p>
                  </div>
                  <input
                    type="text"
                    value={customVariantName}
                    onChange={(e) => setCustomVariantName(e.target.value)}
                    placeholder={`Es. ${record.exercise.name} (Fermo 2s)`}
                    className="w-full px-3 py-2 text-xs bg-[#090C12] border border-white/[0.1] rounded-md text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <select
                    value={customVariantEquip}
                    onChange={(e) => setCustomVariantEquip(e.target.value as EquipmentType)}
                    className="w-full px-3 py-2 text-xs bg-[#090C12] border border-white/[0.1] rounded-md text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    {EQUIPMENT_TYPES.map((eq) => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!customVariantName.trim()}
                    className="w-full py-2 px-4 text-xs font-semibold rounded-md bg-[#1D273B] border border-white/[0.12] text-slate-100 hover:border-amber-500/60 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    Crea variante personalizzata
                  </button>
                </form>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
