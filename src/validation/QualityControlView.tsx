import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  PlayCircle,
  Scan,
  Search,
  ShieldCheck,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { matchesSearchQuery } from '../core/catalogStore';
import { MotionViewport3D } from '../player/MotionViewport3D';
import {
  APPROVAL_STATUS_META,
  type AnatomyConfig,
  type ApprovalStatus,
  type ExerciseAuditReport,
  type MotionExerciseRecord,
} from '../types/motion';
import { runBiomechanicalAudit } from './biomechanicsAudit';

interface QualityControlViewProps {
  records: MotionExerciseRecord[];
  activeRecord: MotionExerciseRecord;
  anatomy: AnatomyConfig;
  onSelectRecord: (id: string) => void;
  onUpdateRecordQA: (
    id: string,
    patch: {
      status?: ApprovalStatus;
      reviewerNote?: string;
      bumpVersion?: boolean;
      auditReport?: ExerciseAuditReport;
    }
  ) => void;
  onBatchAuditComplete: (reports: Record<string, ExerciseAuditReport>) => void;
  onInspectFrameInEditor: (id: string, frameP: number) => void;
}

const CHECK_LABELS: { key: keyof ExerciseAuditReport['checks']; label: string }[] = [
  { key: 'collisions', label: 'Assenza compenetrazioni corpo-attrezzatura' },
  { key: 'limbContact', label: 'Contatto arti con bilancieri, manubri e maniglie' },
  { key: 'footGrounding', label: 'Posizione piedi rispetto al pavimento e rialzi' },
  { key: 'continuity', label: 'Continuità cinematica del movimento' },
  { key: 'cameraFraming', label: 'Stabilità telecamera e corpo interamente visibile' },
  { key: 'coherence', label: 'Coerenza tra esercizio dichiarato e animazione' },
];

export const QualityControlView: React.FC<QualityControlViewProps> = ({
  records,
  activeRecord,
  anatomy,
  onSelectRecord,
  onUpdateRecordQA,
  onBatchAuditComplete,
  onInspectFrameInEditor,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalStatus>('all');
  const [search, setSearch] = useState('');
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });
  const [noteDraft, setNoteDraft] = useState(activeRecord.reviewerNote);
  const [showBeforeGhost, setShowBeforeGhost] = useState(false);
  const [showFramingGuide, setShowFramingGuide] = useState(false);

  useEffect(() => {
    setNoteDraft(activeRecord.reviewerNote);
  }, [activeRecord.exercise.id, activeRecord.reviewerNote]);

  const counts = useMemo(() => {
    const c: Record<ApprovalStatus, number> = {
      draft: 0,
      auto_passed: 0,
      reviewed: 0,
      approved: 0,
    };
    for (const r of records) c[r.status] += 1;
    return c;
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return matchesSearchQuery(
        search,
        r.exercise.name,
        r.exercise.id,
        r.exercise.primaryMuscle,
        r.exercise.equipment,
        r.variantLabel
      );
    });
  }, [records, statusFilter, search]);

  const jumpRelative = useCallback(
    (delta: number) => {
      if (filteredRecords.length === 0) return;
      const idx = filteredRecords.findIndex((r) => r.exercise.id === activeRecord.exercise.id);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + filteredRecords.length) % filteredRecords.length;
      onSelectRecord(filteredRecords[nextIdx].exercise.id);
    },
    [filteredRecords, activeRecord.exercise.id, onSelectRecord]
  );

  const jumpToNextPending = useCallback(() => {
    const pending = filteredRecords.filter((r) => r.status !== 'approved');
    if (pending.length === 0) return;
    const curIdx = pending.findIndex((r) => r.exercise.id === activeRecord.exercise.id);
    const next = pending[(curIdx + 1) % pending.length];
    if (next) onSelectRecord(next.exercise.id);
  }, [filteredRecords, activeRecord.exercise.id, onSelectRecord]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'arrowright' || key === 'arrowdown') {
        e.preventDefault();
        jumpRelative(1);
      } else if (key === 'arrowleft' || key === 'arrowup') {
        e.preventDefault();
        jumpRelative(-1);
      } else if (key === 'g') {
        e.preventDefault();
        setShowBeforeGhost((v) => !v);
      } else if (key === 'a') {
        e.preventDefault();
        onUpdateRecordQA(activeRecord.exercise.id, {
          status: 'approved',
          reviewerNote:
            noteDraft.trim() || 'Verificato visivamente e approvato per rilascio.',
          bumpVersion: activeRecord.status !== 'approved',
        });
        jumpRelative(1);
      } else if (key === 'r') {
        e.preventDefault();
        onUpdateRecordQA(activeRecord.exercise.id, {
          status: 'reviewed',
          reviewerNote: noteDraft.trim() || 'Revisione visiva completata.',
        });
        jumpRelative(1);
      } else if (key === 'b') {
        e.preventDefault();
        onUpdateRecordQA(activeRecord.exercise.id, {
          status: 'draft',
          reviewerNote: noteDraft,
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRecord, noteDraft, onUpdateRecordQA, jumpRelative]);

  const handleRunSingleAudit = () => {
    const report = runBiomechanicalAudit(activeRecord, anatomy);
    const nextStatus: ApprovalStatus =
      activeRecord.status === 'draft' && report.passed ? 'auto_passed' : activeRecord.status;
    onUpdateRecordQA(activeRecord.exercise.id, {
      auditReport: report,
      status: nextStatus,
    });
  };

  const handleRunBatchAudit = async () => {
    if (batchRunning) return;
    setBatchRunning(true);
    setBatchProgress({ done: 0, total: records.length });
    const reports: Record<string, ExerciseAuditReport> = {};

    const chunkSize = 12;
    for (let i = 0; i < records.length; i += chunkSize) {
      const slice = records.slice(i, i + chunkSize);
      for (const rec of slice) {
        reports[rec.exercise.id] = runBiomechanicalAudit(rec, anatomy);
      }
      setBatchProgress({ done: Math.min(records.length, i + chunkSize), total: records.length });
      await new Promise((r) => setTimeout(r, 0));
    }

    onBatchAuditComplete(reports);
    setBatchRunning(false);
  };

  const report = activeRecord.lastAudit;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#090C12]">
      <div className="max-w-[1400px] mx-auto px-6 py-7 space-y-6">
        {/* Header & Batch Audit Trigger */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-display font-semibold text-slate-100">
              Controllo qualità e approvazione
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Verifica geometrica automatica abbinata a revisione visiva umana prima di pubblicare
              o esportare gli esercizi verso GymEngine.
            </p>
          </div>
          <button
            type="button"
            disabled={batchRunning}
            onClick={handleRunBatchAudit}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-500 text-[#090C12] hover:bg-amber-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {batchRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  Audit in corso ({batchProgress.done}/{batchProgress.total})
                </span>
              </>
            ) : (
              <>
                <PlayCircle className="w-4 h-4" />
                <span>Esegui audit su tutti ({records.length})</span>
              </>
            )}
          </button>
        </div>

        {/* 4-State Pipeline Overview Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {(['draft', 'auto_passed', 'reviewed', 'approved'] as ApprovalStatus[]).map((st) => {
            const meta = APPROVAL_STATUS_META[st];
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(active ? 'all' : st)}
                className={`p-4 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#172032] border-amber-500/60'
                    : 'bg-[#0E131D] border-white/[0.08] hover:border-white/[0.16]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${meta.color}`}>{meta.label}</span>
                  <span className="font-mono-tabular text-xl font-semibold text-slate-100">
                    {counts[st]}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">{meta.description}</p>
              </button>
            );
          })}
        </div>

        {/* Main 2-Column QA Workbench */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Queue List */}
          <div className="lg:col-span-5 bg-[#0E131D] border border-white/[0.08] rounded-lg overflow-hidden flex flex-col max-h-[700px]">
            <div className="p-3 border-b border-white/[0.08] flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtra per nome, muscolo o ID…"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#090C12] border border-white/[0.09] rounded-md text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>
              {statusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="text-xs text-amber-400 hover:underline px-2 whitespace-nowrap cursor-pointer"
                >
                  Tutti
                </button>
              )}
            </div>

            <div className="overflow-y-auto divide-y divide-white/[0.05]">
              {filteredRecords.length === 0 ? (
                <div className="p-6 text-center space-y-2.5">
                  <p className="text-xs text-slate-400">
                    Nessun esercizio trovato con i filtri QA correnti.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('all');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#161E2E] border border-white/[0.1] text-amber-300 hover:border-amber-500/50 cursor-pointer"
                  >
                    Mostra tutti gli esercizi
                  </button>
                </div>
              ) : (
                filteredRecords.map((rec) => {
                  const stMeta = APPROVAL_STATUS_META[rec.status];
                  const isSelected = rec.exercise.id === activeRecord.exercise.id;
                  return (
                    <button
                      key={rec.exercise.id}
                      type="button"
                      onClick={() => onSelectRecord(rec.exercise.id)}
                      className={`w-full px-4 py-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected ? 'bg-[#192338]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {rec.exercise.name}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {rec.exercise.primaryMuscle} · {rec.exercise.equipment} ·{' '}
                          <span className="font-mono-tabular">v{rec.version}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-[11px] font-semibold ${stMeta.color}`}>
                          {stMeta.label}
                        </div>
                        {rec.lastAudit && (
                          <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                            {rec.lastAudit.errorCount} err · {rec.lastAudit.warningCount} avv
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Inspection, Audit & Human Approval Panel */}
          <div className="lg:col-span-7 bg-[#0E131D] border border-white/[0.08] rounded-lg overflow-hidden">
            {/* Compact QA Preview Toolbar (outside canvas, zero occlusion) */}
            <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0B0F17] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowBeforeGhost((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    showBeforeGhost
                      ? 'bg-[#161E2E] border-sky-400/60 text-sky-300'
                      : 'border-white/[0.1] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  <span>Confronto Prima / Dopo (G)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFramingGuide((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    showFramingGuide
                      ? 'bg-[#161E2E] border-amber-500/60 text-amber-300'
                      : 'border-white/[0.1] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Riquadro 1:1</span>
                </button>
              </div>
              <button
                type="button"
                onClick={jumpToNextPending}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border border-white/[0.1] text-amber-300 hover:border-amber-500/50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Prossimo da revisionare</span>
              </button>
            </div>

            {/* Embedded 3D Preview for visual review */}
            <div className="h-[300px] border-b border-white/[0.08] relative">
              <MotionViewport3D
                record={activeRecord}
                anatomy={anatomy}
                cameraPreset="hero"
                cameraResetNonce={0}
                playing={true}
                playbackSpeed={1}
                timelineU={0}
                showTrajectory={true}
                showBeforeGhost={showBeforeGhost}
                showFramingGuide={showFramingGuide}
                highlightedGroup={null}
              />
            </div>

            {/* Discreet keyboard shortcut strip */}
            <div className="px-4 py-1.5 border-b border-white/[0.06] bg-[#0B0F17] flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono-tabular overflow-x-auto">
              <span className="whitespace-nowrap">
                Scorciatoie: <strong className="text-emerald-400">A</strong> Approva e avanza ·{' '}
                <strong className="text-sky-400">R</strong> Revisionato ·{' '}
                <strong className="text-slate-200">B</strong> Bozza ·{' '}
                <strong className="text-sky-300">G</strong> Ghost ·{' '}
                <strong className="text-amber-300">←/→</strong> Naviga
              </span>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-display font-semibold text-slate-100">
                    {activeRecord.exercise.name}
                  </h2>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {activeRecord.exercise.id} · {activeRecord.exercise.equipment} · Versione{' '}
                    <span className="font-mono-tabular text-slate-200">{activeRecord.version}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunSingleAudit}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#182234] border border-white/[0.12] text-slate-100 hover:border-amber-500/60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Esegui audit
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectFrameInEditor(activeRecord.exercise.id, 0.25)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-white/[0.1] text-amber-300 hover:border-amber-500/50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Apri in Editor</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Automated Checks Matrix */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    Verifiche biomeccaniche automatiche
                  </span>
                  {report ? (
                    <span
                      className={`font-mono-tabular font-medium ${
                        report.passed ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {report.passed
                        ? 'Superato'
                        : `${report.errorCount} errori, ${report.warningCount} avvisi`}
                    </span>
                  ) : (
                    <span className="text-slate-500">Non ancora eseguito</span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CHECK_LABELS.map((item) => {
                    const ok = report ? report.checks[item.key] : null;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#131926] border border-white/[0.06] text-xs"
                      >
                        <span className="text-slate-300 truncate">{item.label}</span>
                        {ok === null ? (
                          <span className="text-[11px] text-slate-500 shrink-0">—</span>
                        ) : ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Specific Findings List (clickable to jump to exact frame in Editor!) */}
                {report && report.findings.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    {report.findings.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-[#141A26] border border-white/[0.08] text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {f.severity === 'error' ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          )}
                          <span className="text-slate-200">{f.message}</span>
                        </div>
                        {f.frameP !== undefined && (
                          <button
                            type="button"
                            onClick={() =>
                              onInspectFrameInEditor(activeRecord.exercise.id, f.frameP!)
                            }
                            className="text-[11px] font-mono-tabular text-amber-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Vai a {Math.round(f.frameP * 100)}%
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Human Review & 4-State Approval Workflow */}
              <div className="space-y-3 pt-4 border-t border-white/[0.08]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Stato di approvazione umana e note di revisione
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Ultimo agg.: {new Date(activeRecord.updatedAtIso).toLocaleDateString('it-IT')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(['draft', 'auto_passed', 'reviewed', 'approved'] as ApprovalStatus[]).map(
                    (st) => {
                      const meta = APPROVAL_STATUS_META[st];
                      const active = activeRecord.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            onUpdateRecordQA(activeRecord.exercise.id, {
                              status: st,
                              reviewerNote: noteDraft,
                              bumpVersion: st === 'approved' && activeRecord.status !== 'approved',
                            })
                          }
                          className={`py-2 px-3 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#1D283D] border-amber-500/70 text-white'
                              : 'bg-[#131926] border-white/[0.07] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <span className={active ? meta.color : ''}>{meta.label}</span>
                        </button>
                      );
                    }
                  )}
                </div>

                <textarea
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Annotazioni del revisore (es. traiettoria bilanciere corretta, presa verificata, pronto per GymEngine)…"
                  className="w-full px-3 py-2 text-xs bg-[#090C12] border border-white/[0.1] rounded-md text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRecordQA(activeRecord.exercise.id, {
                        reviewerNote: noteDraft,
                        bumpVersion: true,
                      })
                    }
                    className="px-3.5 py-2 text-xs font-medium rounded-md bg-[#161E2E] border border-white/[0.12] text-slate-200 hover:border-white/[0.25] transition-colors cursor-pointer"
                  >
                    Salva note e incrementa versione
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRecordQA(activeRecord.exercise.id, {
                        status: 'approved',
                        reviewerNote:
                          noteDraft.trim() || 'Verificato visivamente e approvato per rilascio.',
                        bumpVersion: activeRecord.status !== 'approved',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-emerald-500 text-[#090C12] hover:bg-emerald-400 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Approva per distribuzione</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
