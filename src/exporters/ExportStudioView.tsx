import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  CheckSquare,
  Download,
  FileCode2,
  FileJson,
  Film,
  FolderArchive,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Square,
} from 'lucide-react';
import { computeRecordHash, isChangedSinceLastExport, matchesSearchQuery } from '../core/catalogStore';
import {
  APPROVAL_STATUS_META,
  DEFAULT_EXPORT_CONFIG,
  type AnatomyConfig,
  type AnatomyViewMode,
  type CameraPresetId,
  type ExportFormatId,
  type ExportJobConfig,
  type MotionExerciseRecord,
} from '../types/motion';
import {
  exportGymEngineBundleZip,
  exportMotionRecord,
  triggerBlobDownload,
} from './universalExporter';

interface ExportStudioViewProps {
  records: MotionExerciseRecord[];
  activeRecord: MotionExerciseRecord;
  anatomy: AnatomyConfig;
  onMarkExportedHashes: (hashes: Record<string, string>) => void;
}

const FORMAT_CARDS: {
  id: ExportFormatId;
  title: string;
  usage: string;
  priority: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'mp4',
    title: 'MP4 H.264',
    usage: 'App fitness, smartphone, GymEngine (480×480 · 20 fps)',
    priority: 'Priorità alta',
    icon: Film,
  },
  {
    id: 'webm',
    title: 'WebM',
    usage: 'Applicazioni web e streaming leggero',
    priority: 'Web',
    icon: Film,
  },
  {
    id: 'glb',
    title: 'GLB Animato',
    usage: 'Blender, Unity, Unreal, Three.js',
    priority: '3D',
    icon: Box,
  },
  {
    id: 'json',
    title: 'JSON Biomeccanico',
    usage: 'Integrazione API, tracciati articolari e versioning',
    priority: 'Dati',
    icon: FileJson,
  },
  {
    id: 'html',
    title: 'HTML Standalone',
    usage: 'Visualizzatore 3D indipendente senza server',
    priority: 'Embed',
    icon: FileCode2,
  },
  {
    id: 'webp',
    title: 'WebP Anteprima',
    usage: 'Anteprime leggere multiposa per cataloghi',
    priority: 'Media',
    icon: Layers,
  },
  {
    id: 'png_transparent',
    title: 'PNG Trasparente',
    usage: 'Schede di allenamento, PDF, documenti e siti',
    priority: 'Priorità alta',
    icon: ImageIcon,
  },
  {
    id: 'png_sequence',
    title: 'Sequenza Immagini (ZIP)',
    usage: 'Montaggio video e produzione editoriale frame-by-frame',
    priority: 'Media',
    icon: FolderArchive,
  },
];

const RESOLUTION_PRESETS = [
  { label: '480 × 480 (GymEngine)', width: 480, height: 480 },
  { label: '720 × 720 (Quadrato HD)', width: 720, height: 720 },
  { label: '1080 × 1080 (Social)', width: 1080, height: 1080 },
  { label: '1280 × 720 (16:9 HD)', width: 1280, height: 720 },
];

export const ExportStudioView: React.FC<ExportStudioViewProps> = ({
  records,
  activeRecord,
  anatomy,
  onMarkExportedHashes,
}) => {
  const [config, setConfig] = useState<ExportJobConfig>({
    ...DEFAULT_EXPORT_CONFIG,
    displayMode: anatomy.displayMode,
    showEquipment: anatomy.showEquipment,
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([activeRecord.exercise.id]);
  const [batchSearch, setBatchSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{
    currentName: string;
    itemIndex: number;
    itemTotal: number;
    itemPct: number;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync selection when active exercise changes, and prune deleted variant IDs without clobbering user batch selection
  useEffect(() => {
    setSelectedIds((prev) => (prev.length <= 1 ? [activeRecord.exercise.id] : prev));
  }, [activeRecord.exercise.id]);

  useEffect(() => {
    const validIds = new Set(records.map((r) => r.exercise.id));
    setSelectedIds((prev) => {
      const cleaned = prev.filter((id) => validIds.has(id));
      return cleaned.length === prev.length ? prev : cleaned;
    });
  }, [records]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const changedSinceLastCount = useMemo(
    () => records.filter((r) => isChangedSinceLastExport(r)).length,
    [records]
  );

  const filteredBatchList = useMemo(() => {
    return records.filter((r) =>
      matchesSearchQuery(
        batchSearch,
        r.exercise.name,
        r.exercise.id,
        r.exercise.primaryMuscle,
        r.exercise.equipment,
        r.variantLabel
      )
    );
  }, [records, batchSearch]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectChangedSinceLastExport = () => {
    const changed = records.filter((r) => isChangedSinceLastExport(r)).map((r) => r.exercise.id);
    setSelectedIds(changed);
    if (changed.length === 0) {
      setStatusMessage("Tutti gli esercizi sono già aggiornati rispetto all'ultimo export.");
    }
  };

  const selectModifiedOnly = () => {
    const mods = records.filter((r) => r.modified).map((r) => r.exercise.id);
    setSelectedIds(mods);
    if (mods.length === 0) {
      setStatusMessage('Nessun esercizio presenta override biomeccanici personalizzati.');
    }
  };

  const selectApprovedOnly = () => {
    const app = records.filter((r) => r.status === 'approved').map((r) => r.exercise.id);
    setSelectedIds(app);
  };

  const applyGymEnginePreset = () => {
    setConfig({
      ...config,
      format: 'mp4',
      width: 480,
      height: 480,
      fps: 20,
      backgroundMode: 'dark',
      cameraPreset: 'hero',
      durationSec: 3.2,
      highlightMode: 'primary_secondary',
      showEquipment: true,
      displayMode: 'ecorche',
    });
  };

  const runIndividualExportQueue = async (targetRecords: MotionExerciseRecord[]) => {
    if (exporting || targetRecords.length === 0) return;
    setExporting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const notes: string[] = [];
    const exportedHashes: Record<string, string> = {};
    try {
      for (let i = 0; i < targetRecords.length; i++) {
        const rec = targetRecords[i];
        setProgress({
          currentName: rec.exercise.name,
          itemIndex: i + 1,
          itemTotal: targetRecords.length,
          itemPct: 5,
        });

        const result = await exportMotionRecord(rec, config, anatomy, (pct) => {
          setProgress({
            currentName: rec.exercise.name,
            itemIndex: i + 1,
            itemTotal: targetRecords.length,
            itemPct: pct,
          });
        });

        triggerBlobDownload(result.blob, result.filename);
        exportedHashes[rec.exercise.id] = computeRecordHash(rec);
        if (result.actualFormatNote) notes.push(result.actualFormatNote);

        if (targetRecords.length > 1 && i < targetRecords.length - 1) {
          await new Promise((r) => setTimeout(r, 320));
        }
      }

      onMarkExportedHashes(exportedHashes);
      const extraNote = notes.length > 0 ? ` (${notes[0]})` : '';
      setStatusMessage(
        targetRecords.length === 1
          ? `Esportazione completata: ${targetRecords[0].exercise.name}${extraNote}`
          : `Esportazione massiva completata: ${targetRecords.length} file scaricati${extraNote}`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore durante la generazione del file.'
      );
    } finally {
      setExporting(false);
      setProgress(null);
    }
  };

  const runGymEngineZipBundle = async (targetRecords: MotionExerciseRecord[]) => {
    if (exporting || targetRecords.length === 0) return;
    setExporting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const { blob, filename, exportedHashes } = await exportGymEngineBundleZip(
        targetRecords,
        config,
        anatomy,
        computeRecordHash,
        (info) => setProgress(info)
      );
      triggerBlobDownload(blob, filename);
      onMarkExportedHashes(exportedHashes);
      setStatusMessage(
        `Pacchetto GymEngine pronto: ${filename} (${targetRecords.length} asset + manifest.json + ATTRIBUTION.txt).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore durante la creazione del pacchetto ZIP.'
      );
    } finally {
      setExporting(false);
      setProgress(null);
    }
  };

  const selectedRecords = useMemo(
    () => records.filter((r) => selectedSet.has(r.exercise.id)),
    [records, selectedSet]
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#090C12]">
      <div className="max-w-[1400px] mx-auto px-6 py-7 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-display font-semibold text-slate-100">
              Esportazione universale e rilascio GymEngine
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Elaborazione interamente locale nel browser, senza registrazione né costi server.
              Rigenera video MP4 H.264, modelli GLB, JSON o un unico pacchetto ZIP versionato con{' '}
              <code className="font-mono-tabular text-slate-300">manifest.json</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={applyGymEnginePreset}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#161E2E] border border-amber-500/40 text-amber-300 hover:bg-[#1E2940] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Preset GymEngine (MP4 480×480 · 20 fps)
          </button>
        </div>

        {/* Format Selection Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FORMAT_CARDS.map((card) => {
            const Icon = card.icon;
            const active = config.format === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setConfig({ ...config, format: card.id })}
                className={`p-4 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#172032] border-amber-500/70'
                    : 'bg-[#0E131D] border-white/[0.08] hover:border-white/[0.16]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-100 font-semibold text-sm">
                    <Icon className={`w-4 h-4 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                    <span>{card.title}</span>
                  </div>
                  <span className="text-[11px] text-slate-400">{card.priority}</span>
                </div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{card.usage}</p>
              </button>
            );
          })}
        </div>

        {/* Configuration + Batch Queue Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Render & Scene Parameters */}
          <div className="lg:col-span-5 bg-[#0E131D] border border-white/[0.08] rounded-lg p-5 space-y-5">
            <h2 className="text-sm font-semibold text-slate-100">Parametri di esportazione</h2>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Risoluzione</label>
              <div className="grid grid-cols-2 gap-1.5">
                {RESOLUTION_PRESETS.map((res) => {
                  const active = config.width === res.width && config.height === res.height;
                  return (
                    <button
                      key={res.label}
                      type="button"
                      onClick={() => setConfig({ ...config, width: res.width, height: res.height })}
                      className={`py-2 px-2.5 text-xs font-mono-tabular rounded-md border transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                          : 'bg-[#131926] border-white/[0.07] text-slate-300 hover:border-white/[0.16]'
                      }`}
                    >
                      {res.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300">Fotogrammi al secondo</label>
                <div className="grid grid-cols-4 gap-1">
                  {[20, 24, 30, 60].map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => setConfig({ ...config, fps })}
                      className={`py-1.5 text-xs font-mono-tabular rounded border transition-colors cursor-pointer ${
                        config.fps === fps
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                          : 'bg-[#131926] border-white/[0.07] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {fps}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300">
                  Durata ripetizione ({config.durationSec.toFixed(1)}s)
                </label>
                <input
                  type="range"
                  min={1.6}
                  max={6.0}
                  step={0.2}
                  value={config.durationSec}
                  onChange={(e) =>
                    setConfig({ ...config, durationSec: parseFloat(e.target.value) })
                  }
                  className="w-full fm-slider mt-2"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Sfondo e colori</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'dark', label: 'Scuro' },
                    { id: 'light', label: 'Chiaro' },
                    { id: 'transparent', label: 'Trasparente' },
                    { id: 'custom', label: 'Colore' },
                  ] as const
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setConfig({ ...config, backgroundMode: bg.id })}
                    className={`py-1.5 px-2 text-xs rounded border transition-colors cursor-pointer ${
                      config.backgroundMode === bg.id
                        ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                        : 'bg-[#131926] border-white/[0.07] text-slate-300 hover:border-white/[0.15]'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
              {config.backgroundMode === 'custom' && (
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="color"
                    value={config.customBgColor}
                    onChange={(e) => setConfig({ ...config, customBgColor: e.target.value })}
                    className="w-9 h-8 bg-transparent border border-white/10 rounded cursor-pointer"
                  />
                  <span className="font-mono-tabular text-xs text-slate-300">
                    {config.customBgColor}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Angolazione telecamera</label>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { id: 'hero', label: '3/4' },
                    { id: 'front', label: 'Fronte' },
                    { id: 'side', label: 'Lato' },
                    { id: 'back', label: 'Retro' },
                    { id: 'top', label: 'Alto' },
                  ] as { id: CameraPresetId; label: string }[]
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setConfig({ ...config, cameraPreset: c.id })}
                    className={`py-1.5 text-xs rounded border transition-colors cursor-pointer ${
                      config.cameraPreset === c.id
                        ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                        : 'bg-[#131926] border-white/[0.07] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300">Muscoli evidenziati</label>
                <select
                  value={config.highlightMode}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      highlightMode: e.target.value as ExportJobConfig['highlightMode'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs bg-[#090C12] border border-white/[0.1] rounded-md text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  <option value="primary_secondary">Primari + Secondari</option>
                  <option value="primary_only">Solo Primari</option>
                  <option value="neutral">Nessuna evidenziazione</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300">Stile anatomico</label>
                <select
                  value={config.displayMode}
                  onChange={(e) =>
                    setConfig({ ...config, displayMode: e.target.value as AnatomyViewMode })
                  }
                  className="w-full px-2.5 py-2 text-xs bg-[#090C12] border border-white/[0.1] rounded-md text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  <option value="ecorche">Muscolare</option>
                  <option value="simplified">Semplificata</option>
                  <option value="skeleton">Scheletrica</option>
                  <option value="xray">Raggi X</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 py-2 px-3 rounded-md bg-[#131926] border border-white/[0.07] cursor-pointer">
              <span className="text-xs text-slate-200 font-medium">
                Includi attrezzatura 3D (bilancieri, panche, macchine)
              </span>
              <input
                type="checkbox"
                checked={config.showEquipment}
                onChange={(e) => setConfig({ ...config, showEquipment: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
            </label>

            <button
              type="button"
              disabled={exporting}
              onClick={() => runIndividualExportQueue([activeRecord])}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#192338] border border-white/[0.14] text-slate-100 hover:border-amber-500/60 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>Esporta solo esercizio attivo ({activeRecord.exercise.name})</span>
            </button>
          </div>

          {/* Right: Batch Selection & GymEngine ZIP Release Builder */}
          <div className="lg:col-span-7 bg-[#0E131D] border border-white/[0.08] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Coda di esportazione massiva e pacchetto GymEngine
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Rileva automaticamente gli esercizi cambiati dall&apos;ultimo rilascio tramite
                  hash biomeccanico.
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-amber-400 font-semibold">
                {selectedIds.length} selezionati
              </span>
            </div>

            {/* Quick Batch Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectChangedSinceLastExport}
                className="px-3 py-1.5 text-xs font-medium rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer"
              >
                Modificati dall&apos;ultimo export ({changedSinceLastCount})
              </button>
              <button
                type="button"
                onClick={selectApprovedOnly}
                className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#131926] border border-white/[0.09] text-slate-200 hover:border-amber-500/50 transition-colors cursor-pointer"
              >
                Solo approvati ({records.filter((r) => r.status === 'approved').length})
              </button>
              <button
                type="button"
                onClick={selectModifiedOnly}
                className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#131926] border border-white/[0.09] text-slate-200 hover:border-amber-500/50 transition-colors cursor-pointer"
              >
                Con override ({records.filter((r) => r.modified).length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-3 py-1.5 text-xs font-medium rounded-md text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                Deseleziona tutti
              </button>
            </div>

            <input
              type="text"
              value={batchSearch}
              onChange={(e) => setBatchSearch(e.target.value)}
              placeholder="Cerca esercizi da aggiungere alla coda…"
              className="w-full px-3 py-2 text-xs bg-[#090C12] border border-white/[0.09] rounded-md text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />

            <div className="max-h-[300px] overflow-y-auto divide-y divide-white/[0.05] border border-white/[0.07] rounded-md bg-[#0A0E16]">
              {filteredBatchList.map((rec) => {
                const checked = selectedSet.has(rec.exercise.id);
                const meta = APPROVAL_STATUS_META[rec.status];
                const hash = computeRecordHash(rec);
                const upToDate = rec.lastExportedHash === hash;
                return (
                  <button
                    key={rec.exercise.id}
                    type="button"
                    onClick={() => toggleSelect(rec.exercise.id)}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      checked ? 'bg-amber-500/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-100 truncate">
                          {rec.exercise.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {rec.exercise.primaryMuscle} · {rec.exercise.equipment} ·{' '}
                          <span className={meta.color}>{meta.label}</span>
                          {upToDate ? (
                            <span className="text-emerald-400"> · Già esportato</span>
                          ) : rec.lastExportedHash ? (
                            <span className="text-amber-300"> · Da rigenerare</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                      v{rec.version} · #{hash.slice(0, 5)}
                    </span>
                  </button>
                );
              })}
            </div>

            {progress && (
              <div className="p-3.5 rounded-md bg-[#131A29] border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 font-medium truncate">
                    Rendering ({progress.itemIndex}/{progress.itemTotal}): {progress.currentName}
                  </span>
                  <span className="font-mono-tabular text-amber-400">{progress.itemPct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#090C12] overflow-hidden">
                  <div
                    style={{ width: `${progress.itemPct}%` }}
                    className="h-full bg-amber-500 transition-all duration-150"
                  />
                </div>
              </div>
            )}

            {statusMessage && (
              <div className="flex items-center gap-2 p-3 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                <Check className="w-4 h-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {errorMessage}
              </div>
            )}

            {/* Two clear actions: Single GymEngine ZIP Release vs Separate Files */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={exporting || selectedRecords.length === 0}
                onClick={() => runGymEngineZipBundle(selectedRecords)}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-semibold rounded-lg bg-amber-500 text-[#090C12] hover:bg-amber-400 disabled:opacity-45 transition-colors cursor-pointer"
              >
                {exporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generazione ZIP…</span>
                  </>
                ) : (
                  <>
                    <Package className="w-4 h-4" />
                    <span>Pacchetto ZIP + manifest.json ({selectedRecords.length})</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={exporting || selectedRecords.length === 0}
                onClick={() => runIndividualExportQueue(selectedRecords)}
                className="inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-semibold rounded-lg bg-[#182234] border border-white/[0.14] text-slate-100 hover:border-amber-500/50 disabled:opacity-45 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>Scarica file separati ({config.format.toUpperCase()})</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
