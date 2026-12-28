import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  GitPullRequest,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { matchesSearchQuery } from '../core/catalogStore';
import { EQUIPMENT_TYPES, MUSCLE_GROUPS } from '../exercises/exercises';
import { exportMotionRecord, triggerBlobDownload } from '../exporters/universalExporter';
import { MotionViewport3D } from '../player/MotionViewport3D';
import type { EquipmentType, MuscleGroup } from '../types/gym';
import {
  APPROVAL_STATUS_META,
  DEFAULT_EXPORT_CONFIG,
  type AnatomyConfig,
  type ApprovalStatus,
  type MotionExerciseRecord,
} from '../types/motion';

interface PublicGalleryViewProps {
  records: MotionExerciseRecord[];
  activeRecord: MotionExerciseRecord;
  anatomy: AnatomyConfig;
  onSelectRecord: (id: string) => void;
  onOpenInEditor: (id: string) => void;
  onOpenInExport: (id: string) => void;
  onPurgeDraftVariants?: () => void;
}

export const PublicGalleryView: React.FC<PublicGalleryViewProps> = ({
  records,
  activeRecord,
  anatomy,
  onSelectRecord,
  onOpenInEditor,
  onOpenInExport,
  onPurgeDraftVariants,
}) => {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<'all' | MuscleGroup>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<'all' | EquipmentType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalStatus>('all');
  const [onlyVariantsOrModified, setOnlyVariantsOrModified] = useState(false);

  const [embedRecord, setEmbedRecord] = useState<MotionExerciseRecord | null>(null);
  const [patchRecord, setPatchRecord] = useState<MotionExerciseRecord | null>(null);
  const [patchSummary, setPatchSummary] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmPurgeDrafts, setConfirmPurgeDrafts] = useState(false);

  const draftVariantCount = useMemo(
    () => records.filter((r) => Boolean(r.parentExerciseId) && r.status === 'draft').length,
    [records]
  );

  useEffect(() => {
    if (!embedRecord && !patchRecord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEmbedRecord(null);
        setPatchRecord(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [embedRecord, patchRecord]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (muscleFilter !== 'all' && r.exercise.primaryMuscle !== muscleFilter) return false;
      if (equipmentFilter !== 'all' && r.exercise.equipment !== equipmentFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (onlyVariantsOrModified && !r.modified && !r.parentExerciseId) return false;
      return matchesSearchQuery(
        search,
        r.exercise.name,
        r.exercise.id,
        r.exercise.primaryMuscle,
        r.exercise.equipment,
        r.variantLabel
      );
    });
  }, [records, search, muscleFilter, equipmentFilter, statusFilter, onlyVariantsOrModified]);

  const approvedCount = useMemo(
    () => records.filter((r) => r.status === 'approved').length,
    [records]
  );
  const variantsCount = useMemo(
    () => records.filter((r) => Boolean(r.parentExerciseId)).length,
    [records]
  );

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in restricted iframe context
    }
  };

  const getEmbedCode = (rec: MotionExerciseRecord) => {
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`.replace(/\/?$/, '/')
        : 'https://ferromotion.org/';
    const safeTitle = rec.exercise.name
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<iframe\n  src="${baseUrl}?exercise=${encodeURIComponent(rec.exercise.id)}&embed=1"\n  title="${safeTitle} — Ferro Motion 3D"\n  width="480"\n  height="480"\n  style="border:0;border-radius:12px;background:#090C12"\n  loading="lazy"\n></iframe>`;
  };

  const getCorrectionPayload = (rec: MotionExerciseRecord) =>
    JSON.stringify(
      {
        contributionType: 'biomechanical_correction',
        exerciseId: rec.exercise.id,
        sourcePoseId: rec.sourcePoseId,
        exerciseName: rec.exercise.name,
        version: rec.version,
        proposedSummary:
          patchSummary.trim() || 'Correzione parametri biomeccanici proposta dalla community.',
        reviewerNote: rec.reviewerNote,
        overrides: rec.overrides,
        licenseConfirmation: 'MIT (original biomechanical parameters)',
      },
      null,
      2
    );

  const handleDownloadJsonQuick = async (rec: MotionExerciseRecord) => {
    try {
      const { blob, filename } = await exportMotionRecord(
        rec,
        { ...DEFAULT_EXPORT_CONFIG, format: 'json' },
        anatomy
      );
      triggerBlobDownload(blob, filename);
    } catch {
      // Ignore transient download cancellation
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#090C12]">
      <div className="max-w-[1400px] mx-auto px-6 py-7 space-y-7">
        {/* Hero Split: Editorial Overview + Interactive Live 3D Stage */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#0E131D] border border-white/[0.08] rounded-xl p-6 space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-amber-400">
                Motore biomeccanico 3D open source · Elaborazione locale nel browser
              </div>
              <h1 className="text-3xl font-display font-semibold tracking-tight text-slate-100 leading-tight">
                Catalogo pubblico di esercizi e animazioni 3D
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                Cerca fra {records.length} esercizi biomeccanici, ruota il modello anatomico,
                personalizza angoli e varianti, scarica senza registrazione o incorpora
                l&apos;animazione nel tuo sito.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/[0.08]">
              <div>
                <div className="font-mono-tabular text-xl font-semibold text-slate-100">
                  {records.length}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Esercizi 3D</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-semibold text-emerald-400">
                  {approvedCount}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Approvati</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl font-semibold text-amber-400">
                  {variantsCount}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Varianti</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => onOpenInEditor(activeRecord.exercise.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-500 text-[#090C12] hover:bg-amber-400 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Personalizza nell&apos;Editor 3D</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadJsonQuick(activeRecord)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#161E2E] border border-white/[0.1] text-slate-200 hover:border-white/[0.2] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>Scarica JSON</span>
              </button>
            </div>
          </div>

          {/* Live 3D Preview Stage */}
          <div className="lg:col-span-7 bg-[#0E131D] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col min-h-[380px]">
            <div className="flex-1 min-h-[310px] relative">
              <MotionViewport3D
                record={activeRecord}
                anatomy={anatomy}
                cameraPreset="hero"
                cameraResetNonce={0}
                playing={true}
                playbackSpeed={1}
                timelineU={0}
                showTrajectory={false}
                highlightedGroup={null}
              />
            </div>
            <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0D1119] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">
                  {activeRecord.exercise.name}
                </div>
                <div className="text-xs text-slate-400 truncate mt-0.5">
                  {activeRecord.exercise.primaryMuscle} · {activeRecord.exercise.equipment} ·{' '}
                  <span className={APPROVAL_STATUS_META[activeRecord.status].color}>
                    {APPROVAL_STATUS_META[activeRecord.status].label}
                  </span>{' '}
                  · <span className="font-mono-tabular">v{activeRecord.version}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEmbedRecord(activeRecord)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-white/[0.1] text-slate-300 hover:text-white hover:border-white/[0.2] transition-colors cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Incorpora</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPatchSummary('');
                    setPatchRecord(activeRecord);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-white/[0.1] text-slate-300 hover:text-amber-300 hover:border-amber-500/40 transition-colors cursor-pointer"
                >
                  <GitPullRequest className="w-3.5 h-3.5" />
                  <span>Proponi correzione</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Filter Bar */}
        <section className="flex flex-wrap items-center gap-3 pb-2 border-b border-white/[0.08]">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca esercizio (es. Panca Piana, Squat, Lat Machine, Curl)…"
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#0E131D] border border-white/[0.1] rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={muscleFilter}
            onChange={(e) => setMuscleFilter(e.target.value as 'all' | MuscleGroup)}
            className="px-3 py-2 text-xs bg-[#0E131D] border border-white/[0.1] rounded-lg text-slate-200 focus:outline-none focus:border-amber-500"
          >
            <option value="all">Tutti i distretti muscolari</option>
            {MUSCLE_GROUPS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={equipmentFilter}
            onChange={(e) => setEquipmentFilter(e.target.value as 'all' | EquipmentType)}
            className="px-3 py-2 text-xs bg-[#0E131D] border border-white/[0.1] rounded-lg text-slate-200 focus:outline-none focus:border-amber-500"
          >
            <option value="all">Tutte le attrezzature</option>
            {EQUIPMENT_TYPES.map((eq) => (
              <option key={eq} value={eq}>
                {eq}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ApprovalStatus)}
            className="px-3 py-2 text-xs bg-[#0E131D] border border-white/[0.1] rounded-lg text-slate-200 focus:outline-none focus:border-amber-500"
          >
            <option value="all">Tutti gli stati QA</option>
            <option value="approved">Approvato</option>
            <option value="reviewed">Revisionato</option>
            <option value="auto_passed">Test superati</option>
            <option value="draft">Bozza</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyVariantsOrModified((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              onlyVariantsOrModified
                ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                : 'bg-[#0E131D] border-white/[0.1] text-slate-300 hover:border-white/[0.2]'
            }`}
          >
            Varianti e modificati
          </button>

          {draftVariantCount > 0 && onPurgeDraftVariants && (
            confirmPurgeDrafts ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onPurgeDraftVariants();
                    setConfirmPurgeDrafts(false);
                  }}
                  className="px-3 py-2 text-xs font-semibold rounded-lg bg-rose-500 text-white hover:bg-rose-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Conferma elimina ({draftVariantCount})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPurgeDrafts(false)}
                  className="px-2.5 py-2 text-xs font-medium rounded-lg border border-white/[0.1] text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  Annulla
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmPurgeDrafts(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Elimina varianti bozza ({draftVariantCount})</span>
              </button>
            )
          )}

          <span className="font-mono-tabular text-xs text-slate-400 ml-auto">
            {filtered.length} risultati
          </span>
        </section>

        {/* Clean Catalog Grid (Zero pill sandwiches, crisp inline metadata) */}
        {filtered.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#0E131D] border border-white/[0.08] text-center space-y-3">
            <p className="text-sm text-slate-300">
              Nessun esercizio corrisponde ai filtri selezionati.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setMuscleFilter('all');
                setEquipmentFilter('all');
                setStatusFilter('all');
                setOnlyVariantsOrModified(false);
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#161E2E] border border-white/[0.12] text-amber-300 hover:border-amber-500/60 transition-colors cursor-pointer"
            >
              Azzera tutti i filtri
            </button>
          </div>
        ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((rec) => {
            const isSelected = rec.exercise.id === activeRecord.exercise.id;
            const meta = APPROVAL_STATUS_META[rec.status];
            return (
              <div
                key={rec.exercise.id}
                onClick={() => onSelectRecord(rec.exercise.id)}
                className={`p-4 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-[#151E30] border-amber-500/60'
                    : 'bg-[#0E131D] border-white/[0.08] hover:border-white/[0.18]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-100 leading-snug">
                      {rec.exercise.name}
                    </h2>
                    <span className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${meta.color}`}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    {rec.exercise.primaryMuscle} · {rec.exercise.equipment} ·{' '}
                    <span className="font-mono-tabular">v{rec.version}</span>
                    {rec.variantLabel && (
                      <span className="text-amber-300"> · {rec.variantLabel}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 line-clamp-2 pt-0.5">
                    {rec.exercise.techniqueCues || rec.exercise.techniqueExecution}
                  </p>
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.06]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenInEditor(rec.exercise.id)}
                      className="font-medium text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      Modifica 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInExport(rec.exercise.id)}
                      className="text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      Esporta
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <button
                      type="button"
                      onClick={() => setEmbedRecord(rec)}
                      className="hover:text-slate-200 transition-colors cursor-pointer"
                    >
                      Incorpora
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPatchSummary('');
                        setPatchRecord(rec);
                      }}
                      className="hover:text-slate-200 transition-colors cursor-pointer"
                    >
                      Correggi
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
        )}
      </div>

      {/* Embed Code Modal */}
      {embedRecord && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setEmbedRecord(null)}
        >
          <div
            className="w-full max-w-xl bg-[#111722] border border-white/[0.12] rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-display font-semibold text-slate-100">
                  Incorpora animazione — {embedRecord.exercise.name}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Copia il frammento HTML per integrare il player 3D nel tuo sito o scarica il
                  visualizzatore standalone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmbedRecord(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="p-3.5 rounded-lg bg-[#090C12] border border-white/[0.08] text-xs font-mono-tabular text-slate-200 overflow-x-auto">
              {getEmbedCode(embedRecord)}
            </pre>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => copyText(getEmbedCode(embedRecord), 'embed')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-amber-500 text-[#090C12] hover:bg-amber-400 transition-colors cursor-pointer"
              >
                {copiedId === 'embed' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copiato</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copia codice iframe</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const { blob, filename } = await exportMotionRecord(
                      embedRecord,
                      { ...DEFAULT_EXPORT_CONFIG, format: 'html' },
                      anatomy
                    );
                    triggerBlobDownload(blob, filename);
                  } catch {
                    // Ignore transient download cancellation
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#182234] border border-white/[0.1] text-slate-200 hover:border-white/[0.2] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Scarica HTML Standalone</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Community Correction Proposal Modal */}
      {patchRecord && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPatchRecord(null)}
        >
          <div
            className="w-full max-w-xl bg-[#111722] border border-white/[0.12] rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-display font-semibold text-slate-100">
                  Proponi una correzione biomeccanica
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Genera un pacchetto patch JSON con le modifiche eseguite su{' '}
                  <span className="text-slate-200">{patchRecord.exercise.name}</span> pronto per
                  una Pull Request su GitHub.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPatchRecord(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">
                Descrizione della correzione proposta
              </label>
              <textarea
                rows={2}
                value={patchSummary}
                onChange={(e) => setPatchSummary(e.target.value)}
                placeholder="Es. Ridotto flare gomiti di 10° e aggiunto fermo al petto di 1s per eliminare compenetrazione…"
                className="w-full px-3 py-2 text-xs bg-[#090C12] border border-white/[0.1] rounded-md text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <pre className="p-3.5 rounded-lg bg-[#090C12] border border-white/[0.08] text-[11px] font-mono-tabular text-slate-300 max-h-56 overflow-auto">
              {getCorrectionPayload(patchRecord)}
            </pre>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => copyText(getCorrectionPayload(patchRecord), 'patch')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-amber-500 text-[#090C12] hover:bg-amber-400 transition-colors cursor-pointer"
              >
                {copiedId === 'patch' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Patch copiata</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copia patch JSON</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([getCorrectionPayload(patchRecord)], {
                    type: 'application/json',
                  });
                  triggerBlobDownload(blob, `${patchRecord.exercise.id}.patch.json`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#182234] border border-white/[0.1] text-slate-200 hover:border-white/[0.2] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Scarica file .patch.json</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
