import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { preloadAnatomyAtlas } from './anatomy/anatomyAtlas3d';
import {
  bumpVersionString,
  createVariantRecord,
  importWorkspaceBackupOrPatch,
  loadAnatomyConfig,
  loadMotionCatalog,
  saveAnatomyConfig,
  saveMotionCatalog,
} from './core/catalogStore';
import { getDefaultOverridesForExercise } from './core/defaultMultiPointCurves';
import { isOverrideModified } from './core/motionEditorEngine';
import type { EquipmentType } from './types/gym';
import {
  DEFAULT_ANATOMY_CONFIG,
  type AnatomyConfig,
  type ApprovalStatus,
  type ExerciseAuditReport,
  type MotionExerciseRecord,
  type MotionOverrideSpec,
  type StudioTab,
} from './types/motion';
import { MotionViewport3D } from './player/MotionViewport3D';

const BiomechanicalEditorView = lazy(() =>
  import('./editor/BiomechanicalEditorView').then((m) => ({ default: m.BiomechanicalEditorView }))
);
const ExportStudioView = lazy(() =>
  import('./exporters/ExportStudioView').then((m) => ({ default: m.ExportStudioView }))
);
const OpenSourceView = lazy(() =>
  import('./gallery/OpenSourceView').then((m) => ({ default: m.OpenSourceView }))
);
const PublicGalleryView = lazy(() =>
  import('./gallery/PublicGalleryView').then((m) => ({ default: m.PublicGalleryView }))
);
const QualityControlView = lazy(() =>
  import('./validation/QualityControlView').then((m) => ({ default: m.QualityControlView }))
);

const NAV_ITEMS: { id: StudioTab; label: string }[] = [
  { id: 'gallery', label: 'Catalogo' },
  { id: 'editor', label: 'Editor 3D' },
  { id: 'quality', label: 'Qualità' },
  { id: 'export', label: 'Esporta' },
  { id: 'opensource', label: 'Open Source' },
];

export default function App() {
  const urlParams = useMemo(
    () => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null),
    []
  );
  const isEmbedMode = urlParams?.get('embed') === '1';
  const isCaptureMode = urlParams?.get('capture') === '1';
  const embedControlsMinimal = urlParams?.get('controls') === 'minimal';
  const embedRequestedId = urlParams?.get('exercise')?.trim() || '';
  const embedSourceLocal = urlParams?.get('source') === 'local';

  const [savedRecords, setSavedRecords] = useState<MotionExerciseRecord[]>(() =>
    loadMotionCatalog({ ignoreLocalOverlay: isEmbedMode && !embedSourceLocal })
  );
  // Temporary in-memory drafts per exercise ID — never auto-saved to localStorage until user clicks "Salva"
  const [draftOverridesById, setDraftOverridesById] = useState<Record<string, MotionOverrideSpec>>({});
  const [activeTab, setActiveTab] = useState<StudioTab>('editor');
  const [activeId, setActiveId] = useState<string>(() => embedRequestedId || '1');
  const [embedActiveId, setEmbedActiveId] = useState<string>(() => embedRequestedId);
  const [anatomy, setAnatomy] = useState<AnatomyConfig>(() =>
    isEmbedMode ? { ...DEFAULT_ANATOMY_CONFIG } : loadAnatomyConfig()
  );
  const [timelineU, setTimelineU] = useState(0);
  const [playing, setPlaying] = useState(!isCaptureMode);

  const records = useMemo(
    () =>
      savedRecords.map((r) => {
        const draft = draftOverridesById[r.exercise.id];
        if (!draft) return r;
        const baseline = getDefaultOverridesForExercise(r.exercise);
        return {
          ...r,
          overrides: draft,
          modified: isOverrideModified(draft, baseline),
        };
      }),
    [savedRecords, draftOverridesById]
  );

  // Warm up BodyParts3D atlas immediately at startup
  useEffect(() => {
    preloadAnatomyAtlas();
  }, []);

  // Persist only explicitly saved edits, variants, QA statuses, and audits in localStorage (studio mode only)
  useEffect(() => {
    if (isEmbedMode) return;
    saveMotionCatalog(savedRecords);
  }, [savedRecords, isEmbedMode]);

  // Persist anatomy preferences cleanly in localStorage (studio mode only)
  useEffect(() => {
    if (isEmbedMode) return;
    saveAnatomyConfig(anatomy);
  }, [anatomy, isEmbedMode]);

  const embedRecord = useMemo(() => {
    if (!isEmbedMode || !embedActiveId) return null;
    const found = records.find((r) => r.exercise.id === embedActiveId) ?? null;
    if (!found || found.exercise.embedAvailable === false) return null;
    return found;
  }, [isEmbedMode, embedActiveId, records]);

  // Allow headless Playwright media builder to hot-swap exercises without reloading the 3D atlas
  useEffect(() => {
    if (!isEmbedMode || !isCaptureMode || typeof window === 'undefined') return;
    window.__ferroSelectExercise = (id: string) => {
      const exists = records.some((r) => r.exercise.id === id && r.exercise.embedAvailable !== false);
      if (!exists) return false;
      setEmbedActiveId(id);
      return true;
    };
    return () => {
      delete window.__ferroSelectExercise;
    };
  }, [isEmbedMode, isCaptureMode, records]);

  // Notify parent GymEngine host iframe about embed readiness or missing/unavailable exercise
  useEffect(() => {
    if (!isEmbedMode || typeof window === 'undefined' || window.parent === window) return;
    if (!embedRecord) {
      window.parent.postMessage(
        {
          type: 'ferro:not_found',
          exerciseId: embedActiveId,
        },
        '*'
      );
      return;
    }
    window.parent.postMessage(
      {
        type: 'ferro:ready',
        exerciseId: embedRecord.exercise.id,
        status: embedRecord.status,
        version: embedRecord.version,
      },
      '*'
    );
  }, [isEmbedMode, embedRecord, embedActiveId]);

  const activeRecord = useMemo(
    () => records.find((r) => r.exercise.id === activeId) ?? records[0],
    [records, activeId]
  );

  const activeSavedRecord = useMemo(
    () => savedRecords.find((r) => r.exercise.id === activeRecord.exercise.id) ?? savedRecords[0],
    [savedRecords, activeRecord]
  );

  const hasUnsavedChanges = Boolean(draftOverridesById[activeRecord.exercise.id]);

  const handleSelectRecord = (id: string) => {
    setActiveId(id);
    setTimelineU(0);
  };

  // Slider & curve edits stay temporary in memory until the user clicks "Salva"
  const handleUpdateOverrides = (next: MotionOverrideSpec) => {
    const targetId = activeRecord.exercise.id;
    const isSameAsSaved = !isOverrideModified(next, activeSavedRecord.overrides);
    setDraftOverridesById((prev) => {
      if (isSameAsSaved) {
        if (!(targetId in prev)) return prev;
        const copy = { ...prev };
        delete copy[targetId];
        return copy;
      }
      return { ...prev, [targetId]: next };
    });
  };

  const handleSaveActiveDraft = () => {
    const targetId = activeRecord.exercise.id;
    const draft = draftOverridesById[targetId];
    if (!draft) return;
    const baseline = getDefaultOverridesForExercise(activeRecord.exercise);
    const modified = isOverrideModified(draft, baseline);
    setSavedRecords((prev) =>
      prev.map((r) => {
        if (r.exercise.id !== targetId) return r;
        return {
          ...r,
          overrides: draft,
          modified,
          updatedAtIso: new Date().toISOString(),
        };
      })
    );
    setDraftOverridesById((prev) => {
      if (!(targetId in prev)) return prev;
      const copy = { ...prev };
      delete copy[targetId];
      return copy;
    });
  };

  const handleDiscardActiveDraft = () => {
    const targetId = activeRecord.exercise.id;
    setDraftOverridesById((prev) => {
      if (!(targetId in prev)) return prev;
      const copy = { ...prev };
      delete copy[targetId];
      return copy;
    });
  };

  const handleResetOverrides = () => {
    handleUpdateOverrides(getDefaultOverridesForExercise(activeRecord.exercise));
  };

  const handleCreateVariant = (opts: {
    name: string;
    variantLabel: string;
    equipment?: EquipmentType;
    overrides: MotionOverrideSpec;
    note?: string;
  }) => {
    const variant = createVariantRecord(activeRecord, opts);
    setSavedRecords((prev) => [variant, ...prev]);
    setActiveId(variant.exercise.id);
    setTimelineU(0);
  };

  const handleDeleteVariant = (id: string) => {
    const target = savedRecords.find((r) => r.exercise.id === id);
    if (!target || !target.parentExerciseId) return;
    const fallbackId = target.parentExerciseId;
    setSavedRecords((prev) => prev.filter((r) => r.exercise.id !== id));
    setDraftOverridesById((prev) => {
      if (!(id in prev)) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    if (activeId === id) {
      setActiveId(fallbackId);
      setTimelineU(0);
    }
  };

  const handlePurgeDraftVariants = () => {
    const removedIds = new Set(
      savedRecords
        .filter((r) => Boolean(r.parentExerciseId) && r.status === 'draft')
        .map((r) => r.exercise.id)
    );
    if (removedIds.size === 0) return;
    setSavedRecords((prev) => prev.filter((r) => !removedIds.has(r.exercise.id)));
    setDraftOverridesById((prev) => {
      const next = { ...prev };
      for (const id of removedIds) delete next[id];
      return next;
    });
    if (removedIds.has(activeId)) {
      const fallback = savedRecords.find((r) => !removedIds.has(r.exercise.id));
      if (fallback) {
        setActiveId(fallback.exercise.id);
        setTimelineU(0);
      }
    }
  };

  const handleUpdateRecordQA = (
    id: string,
    patch: {
      status?: ApprovalStatus;
      reviewerNote?: string;
      bumpVersion?: boolean;
      auditReport?: ExerciseAuditReport;
    }
  ) => {
    const pendingDraft = draftOverridesById[id];
    setSavedRecords((prev) =>
      prev.map((r) => {
        if (r.exercise.id !== id) return r;
        const nextOverrides = pendingDraft ?? r.overrides;
        const baseline = getDefaultOverridesForExercise(r.exercise);
        return {
          ...r,
          overrides: nextOverrides,
          modified: isOverrideModified(nextOverrides, baseline),
          status: patch.status ?? r.status,
          reviewerNote: patch.reviewerNote ?? r.reviewerNote,
          version: patch.bumpVersion ? bumpVersionString(r.version) : r.version,
          lastAudit: patch.auditReport ?? r.lastAudit,
          updatedAtIso: new Date().toISOString(),
        };
      })
    );
    if (pendingDraft) {
      setDraftOverridesById((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }
  };

  const handleBatchAuditComplete = (reports: Record<string, ExerciseAuditReport>) => {
    setSavedRecords((prev) =>
      prev.map((r) => {
        const rep = reports[r.exercise.id];
        if (!rep) return r;
        const nextStatus: ApprovalStatus =
          r.status === 'draft' && rep.passed
            ? 'auto_passed'
            : !rep.passed && r.status === 'auto_passed'
              ? 'draft'
              : r.status;
        return {
          ...r,
          status: nextStatus,
          lastAudit: rep,
        };
      })
    );
  };

  const handleInspectFrameInEditor = (id: string, frameP: number) => {
    setActiveId(id);
    setPlaying(false);
    setTimelineU(frameP);
    setActiveTab('editor');
  };

  const handleMarkExportedHashes = (hashes: Record<string, string>) => {
    const nowIso = new Date().toISOString();
    setSavedRecords((prev) =>
      prev.map((r) => {
        const nextHash = hashes[r.exercise.id];
        if (!nextHash) return r;
        return {
          ...r,
          lastExportedHash: nextHash,
          lastExportedAtIso: nowIso,
        };
      })
    );
  };

  const handleImportCatalog = (rawJson: string) => {
    const result = importWorkspaceBackupOrPatch(rawJson, savedRecords);
    setSavedRecords(result.records);
    setDraftOverridesById({});
    return {
      summary: result.summary,
      focusExerciseId: result.focusExerciseId,
    };
  };

  if (isEmbedMode) {
    if (!embedRecord) {
      return (
        <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#090C12] text-slate-100">
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-5 text-center gap-1.5">
            <div className="text-sm font-semibold text-slate-200">
              Esercizio non disponibile
            </div>
            {embedRequestedId && (
              <div className="text-[11px] font-mono-tabular text-slate-500">
                ID {embedRequestedId}
              </div>
            )}
          </div>
          <div className="px-3 py-1.5 border-t border-white/[0.08] bg-[#0B0F17] flex items-center justify-between gap-2 text-[10px] text-slate-400">
            <span className="truncate">Ferro Motion</span>
            <span className="whitespace-nowrap shrink-0 text-slate-500">
              BodyParts3D · CC BY-SA 2.1
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#090C12] text-slate-100">
        <div className="flex-1 min-h-0">
          <MotionViewport3D
            record={embedRecord}
            anatomy={anatomy}
            cameraPreset="hero"
            cameraResetNonce={0}
            playing={playing}
            playbackSpeed={1}
            timelineU={timelineU}
            showTrajectory={false}
            highlightedGroup={null}
            isEmbed
            captureMode={isCaptureMode}
          />
        </div>
        {!isCaptureMode && (
          <div
            className={`border-t border-white/[0.08] bg-[#0B0F17] flex items-center justify-between gap-2 ${
              embedControlsMinimal ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
            }`}
          >
            <span className="font-medium text-slate-200 truncate">
              {embedRecord.exercise.name}
            </span>
            <span className="text-[10px] text-slate-500 whitespace-nowrap shrink-0">
              BodyParts3D · CC BY-SA 2.1
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#090C12] text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.08] bg-[#0B0F17] flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('gallery')}
          className="font-display text-lg font-bold tracking-tight text-slate-100 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Ferro Motion
        </button>

        {/* Zone 2: 5 Concise Single-Line Navigation Links */}
        <nav
          aria-label="Navigazione principale"
          className="flex items-center gap-6 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-amber-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-[#090C12] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Esporta MP4
          </button>
        </div>
      </header>

      {/* Active Workspace */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center bg-[#090C12] text-xs text-slate-400">
              Caricamento modulo Studio…
            </div>
          }
        >
          {activeTab === 'editor' && activeRecord && (
            <BiomechanicalEditorView
              record={activeRecord}
              allRecords={records}
              anatomy={anatomy}
              timelineU={timelineU}
              playing={playing}
              onSelectRecord={handleSelectRecord}
              onUpdateOverrides={handleUpdateOverrides}
              onResetOverrides={handleResetOverrides}
              hasUnsavedChanges={hasUnsavedChanges}
              onSaveChanges={handleSaveActiveDraft}
              onDiscardChanges={handleDiscardActiveDraft}
              onUpdateAnatomy={setAnatomy}
              onCreateVariant={handleCreateVariant}
              onDeleteVariant={handleDeleteVariant}
              onTimelineChange={setTimelineU}
              onPlayingChange={setPlaying}
              onNavigateToQuality={() => setActiveTab('quality')}
              onNavigateToExport={() => setActiveTab('export')}
            />
          )}

          {activeTab === 'gallery' && activeRecord && (
            <PublicGalleryView
              records={records}
              activeRecord={activeRecord}
              anatomy={anatomy}
              onSelectRecord={handleSelectRecord}
              onOpenInEditor={(id) => {
                handleSelectRecord(id);
                setActiveTab('editor');
              }}
              onOpenInExport={(id) => {
                handleSelectRecord(id);
                setActiveTab('export');
              }}
              onPurgeDraftVariants={handlePurgeDraftVariants}
            />
          )}

          {activeTab === 'quality' && activeRecord && (
            <QualityControlView
              records={records}
              activeRecord={activeRecord}
              anatomy={anatomy}
              onSelectRecord={handleSelectRecord}
              onUpdateRecordQA={handleUpdateRecordQA}
              onBatchAuditComplete={handleBatchAuditComplete}
              onInspectFrameInEditor={handleInspectFrameInEditor}
            />
          )}

          {activeTab === 'export' && activeRecord && (
            <ExportStudioView
              records={records}
              activeRecord={activeRecord}
              anatomy={anatomy}
              onMarkExportedHashes={handleMarkExportedHashes}
            />
          )}

          {activeTab === 'opensource' && (
            <OpenSourceView
              records={savedRecords}
              onImportCatalog={handleImportCatalog}
              onInspectExercise={(id) => {
                handleSelectRecord(id);
                setActiveTab('editor');
              }}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
}
