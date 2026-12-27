import React, { useEffect, useMemo, useState } from 'react';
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
import { BiomechanicalEditorView } from './editor/BiomechanicalEditorView';
import { ExportStudioView } from './exporters/ExportStudioView';
import { OpenSourceView } from './gallery/OpenSourceView';
import { PublicGalleryView } from './gallery/PublicGalleryView';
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
import { QualityControlView } from './validation/QualityControlView';
import { MotionViewport3D } from './player/MotionViewport3D';

const NAV_ITEMS: { id: StudioTab; label: string }[] = [
  { id: 'gallery', label: 'Catalogo' },
  { id: 'editor', label: 'Editor 3D' },
  { id: 'quality', label: 'Qualità' },
  { id: 'export', label: 'Esporta' },
  { id: 'opensource', label: 'Open Source' },
];

export default function App() {
  const isEmbedMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('embed') === '1';
  const [records, setRecords] = useState<MotionExerciseRecord[]>(() => loadMotionCatalog());
  const [activeTab, setActiveTab] = useState<StudioTab>('editor');
  const [activeId, setActiveId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qId = params.get('exercise');
      if (qId) return qId;
    }
    return 'ex_panca_piana_bil';
  });
  const [anatomy, setAnatomy] = useState<AnatomyConfig>(() => loadAnatomyConfig());
  const [timelineU, setTimelineU] = useState(0);
  const [playing, setPlaying] = useState(true);

  // Warm up BodyParts3D atlas immediately at startup
  useEffect(() => {
    preloadAnatomyAtlas();
  }, []);

  // Persist edits, variants, QA statuses, and audits cleanly in localStorage
  useEffect(() => {
    saveMotionCatalog(records);
  }, [records]);

  // Persist anatomy preferences (sex, height, ratios, display mode) cleanly in localStorage
  useEffect(() => {
    saveAnatomyConfig(anatomy);
  }, [anatomy]);

  const activeRecord = useMemo(
    () => records.find((r) => r.exercise.id === activeId) ?? records[0],
    [records, activeId]
  );

  const handleSelectRecord = (id: string) => {
    setActiveId(id);
    setTimelineU(0);
  };

  const handleUpdateOverrides = (next: MotionOverrideSpec) => {
    const baseline = getDefaultOverridesForExercise(activeRecord.exercise);
    const modified = isOverrideModified(next, baseline);
    setRecords((prev) =>
      prev.map((r) => {
        if (r.exercise.id !== activeRecord.exercise.id) return r;
        return {
          ...r,
          overrides: next,
          modified,
          // Editing biomechanical parameters returns approved items to draft until re-verified
          status: modified && r.status === 'approved' ? 'draft' : r.status,
          updatedAtIso: new Date().toISOString(),
        };
      })
    );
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
    setRecords((prev) => [variant, ...prev]);
    setActiveId(variant.exercise.id);
    setTimelineU(0);
  };

  const handleDeleteVariant = (id: string) => {
    const target = records.find((r) => r.exercise.id === id);
    if (!target || !target.parentExerciseId) return;
    const fallbackId = target.parentExerciseId;
    setRecords((prev) => prev.filter((r) => r.exercise.id !== id));
    if (activeId === id) {
      setActiveId(fallbackId);
      setTimelineU(0);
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
    setRecords((prev) =>
      prev.map((r) => {
        if (r.exercise.id !== id) return r;
        return {
          ...r,
          status: patch.status ?? r.status,
          reviewerNote: patch.reviewerNote ?? r.reviewerNote,
          version: patch.bumpVersion ? bumpVersionString(r.version) : r.version,
          lastAudit: patch.auditReport ?? r.lastAudit,
          updatedAtIso: new Date().toISOString(),
        };
      })
    );
  };

  const handleBatchAuditComplete = (reports: Record<string, ExerciseAuditReport>) => {
    setRecords((prev) =>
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
    setRecords((prev) =>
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
    const result = importWorkspaceBackupOrPatch(rawJson, records);
    setRecords(result.records);
    return {
      summary: result.summary,
      focusExerciseId: result.focusExerciseId,
    };
  };

  if (isEmbedMode && activeRecord) {
    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#090C12] text-slate-100">
        <div className="flex-1 min-h-0">
          <MotionViewport3D
            record={activeRecord}
            anatomy={anatomy}
            cameraPreset="hero"
            cameraResetNonce={0}
            playing={playing}
            playbackSpeed={1}
            timelineU={timelineU}
            showTrajectory={false}
            highlightedGroup={null}
          />
        </div>
        <div className="px-4 py-2 border-t border-white/[0.08] bg-[#0B0F17] flex items-center justify-between text-xs">
          <span className="font-medium text-slate-200 truncate">{activeRecord.exercise.name}</span>
          <span className="text-slate-400 whitespace-nowrap shrink-0">Ferro Motion</span>
        </div>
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
            records={records}
            onImportCatalog={handleImportCatalog}
            onInspectExercise={(id) => {
              handleSelectRecord(id);
              setActiveTab('editor');
            }}
          />
        )}
      </main>
    </div>
  );
}
