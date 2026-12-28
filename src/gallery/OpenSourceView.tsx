import React, { useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FolderTree,
  Layers,
  Scale,
  Upload,
} from 'lucide-react';
import {
  buildGitHubCommitFile,
  buildWorkspaceBackupJson,
} from '../core/catalogStore';
import { triggerBlobDownload } from '../exporters/universalExporter';
import type { MotionExerciseRecord } from '../types/motion';

interface OpenSourceViewProps {
  records: MotionExerciseRecord[];
  onImportCatalog: (rawJson: string) => { summary: string; focusExerciseId?: string };
  onInspectExercise: (id: string) => void;
}

const MODULES = [
  { name: 'core', desc: 'Motore biomeccanico, cinematica inversa 2-bone, tempo a 4 fasi e solver collisioni' },
  { name: 'anatomy', desc: 'Atlante anatomico BodyParts3D, proporzioni antropometriche, modalità visive e trasparenze' },
  { name: 'equipment', desc: 'Attrezzature 3D parametriche: bilancieri, EZ, manubri, panche, cavi, Multipower e macchine' },
  { name: 'exercises', desc: '234 definizioni esercizi allineate al catalogo GymEngine con metadati muscolari e preset varianti' },
  { name: 'editor', desc: 'Editor biomeccanico visuale con timeline inferiore, gizmo 3D e curva di tensione' },
  { name: 'player', desc: 'Visualizzatore 3D WebGL integrabile con orbit camera, ghost diff, riquadro 1:1 e traiettorie' },
  { name: 'exporters', desc: 'Esportazione universale e rilascio GymEngine ZIP + manifest.json con tracciamento hash' },
  { name: 'validation', desc: 'Audit biomeccanico automatico, coda di revisione rapida e approvazione umana a 4 stati' },
  { name: 'gallery', desc: 'Catalogo pubblico gratuito senza registrazione con embed, patch community e backup' },
];

const LICENSES = [
  {
    layer: 'Codice sorgente originale (Ferro Motion)',
    license: 'MIT License',
    notes: 'Include solver biomeccanico, editor visuale, attrezzature procedurali, esportatori e validazione. Riutilizzabile liberamente anche in progetti commerciali come GymEngine.',
  },
  {
    layer: 'Modelli anatomici derivati (public/models/atlas-fast.bin)',
    license: 'CC BY-SA 2.1 Japan',
    notes: 'Derivato da BodyParts3D (© The Database Center for Life Science, DBCLS — Mitsuhashi et al., Nucleic Acids Research 2009) tramite adattamento OrganUI. Obbligo di attribuzione e condivisione allo stesso modo.',
  },
  {
    layer: 'Video MP4/WebM e screenshot derivati dal modello anatomico',
    license: 'CC BY-SA 2.1 Japan (attribuzione richiesta)',
    notes: 'I render che includono le mesh BodyParts3D preservano l’attribuzione a DBCLS e il link alla licenza CC BY-SA 2.1 Japan. I render in geometria semplificata indipendente seguono la licenza del generatore.',
  },
  {
    layer: 'Definizioni biomeccaniche JSON e parametri cinematici',
    license: 'MIT / Open Spec (indipendente dagli asset derivati)',
    notes: 'Coordinate articolari, curve di tempo, angoli e metadati di versione sono completamente disaccoppiati dalle mesh anatomiche di terze parti.',
  },
];

const ROADMAP = [
  { phase: '01', title: 'Modello anatomico maschile/femminile, gizmo 3D e riquadro 1:1', status: 'Implementato' },
  { phase: '02', title: 'Editor visuale, fotogrammi chiave e curva di tensione in timeline', status: 'Implementato' },
  { phase: '03', title: 'Revisione rapida con ghost Prima/Dopo, scorciatoie e 4 stati QA', status: 'Implementato' },
  { phase: '04', title: 'Esportazione MP4 H.264 (480×480 @ 20 fps) e pacchetto ZIP + manifest', status: 'Implementato' },
  { phase: '05', title: 'Backup catalogo, importazione patch community e file commit GitHub', status: 'Implementato' },
  { phase: '06', title: 'Separazione repository open source Ferro Motion con LICENSE MIT', status: 'Implementato' },
  { phase: '07', title: 'Portale pubblico e contributi della community senza registrazione', status: 'Attivo' },
];

export const OpenSourceView: React.FC<OpenSourceViewProps> = ({
  records,
  onImportCatalog,
  onInspectExercise,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'ok' | 'err';
    message: string;
    focusId?: string;
  } | null>(null);
  const [commitPreview, setCommitPreview] = useState<string | null>(null);
  const [copiedCommit, setCopiedCommit] = useState(false);

  const modifiedCount = records.filter((r) => r.modified || Boolean(r.parentExerciseId)).length;
  const approvedCount = records.filter((r) => r.status === 'approved').length;

  const handleExportBackup = () => {
    const json = buildWorkspaceBackupJson(records);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    triggerBlobDownload(
      new Blob([json], { type: 'application/json' }),
      `ferro_motion_backup_${stamp}.json`
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const result = onImportCatalog(raw);
      setImportFeedback({
        type: 'ok',
        message: result.summary,
        focusId: result.focusExerciseId,
      });
    } catch (err) {
      setImportFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Errore durante la lettura del file JSON.',
      });
    }
  };

  const handleGenerateCommit = () => {
    setCommitPreview(buildGitHubCommitFile(records));
    setCopiedCommit(false);
  };

  const handleDownloadCommit = () => {
    const code = commitPreview ?? buildGitHubCommitFile(records);
    triggerBlobDownload(
      new Blob([code], { type: 'text/typescript;charset=utf-8' }),
      'verifiedMotionOverrides.ts'
    );
  };

  const handleCopyCommit = async () => {
    if (!commitPreview) return;
    try {
      await navigator.clipboard?.writeText(commitPreview);
      setCopiedCommit(true);
      setTimeout(() => setCopiedCommit(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#090C12]">
      <div className="max-w-[1160px] mx-auto px-6 py-8 space-y-10">
        {/* Project Separation */}
        <section className="space-y-4">
          <h1 className="text-2xl font-display font-semibold text-slate-100">
            Architettura open source e separazione delle licenze
          </h1>
          <p className="text-sm text-slate-400 max-w-3xl leading-relaxed">
            Ferro Motion separa il generatore 3D open source dall&apos;applicazione di allenamento{' '}
            <strong className="text-slate-200">Ferro</strong>. In questo modo{' '}
            <strong className="text-slate-200">GymEngine</strong> diventa il primo utilizzatore
            degli asset approvati (es. MP4 480×480 @ 20 fps), mantenendo il proprio valore su
            programmazione, carichi, VBT e analisi delle prestazioni senza appesantire il client.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="p-5 rounded-lg bg-[#0E131D] border border-white/[0.08] space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Layers className="w-4 h-4 text-slate-400" />
                <span>Ferro</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Applicazione gratuita per allenamento, diario, progressione e gestione schede.
              </p>
            </div>
            <div className="p-5 rounded-lg bg-[#0E131D] border border-amber-500/35 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                <Layers className="w-4 h-4 text-amber-400" />
                <span>Ferro Motion</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Generatore open source di esercizi e animazioni 3D con editor visuale, audit
                automatico, approvazione umana ed esportazione universale nel browser.
              </p>
            </div>
          </div>
        </section>

        {/* Backup, Community Patch Import & GitHub Commit Generator */}
        <section className="space-y-4 pt-6 border-t border-white/[0.08]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-display font-semibold text-slate-100">
                Backup catalogo, patch community e commit GitHub
              </h2>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                Salva tutte le modifiche locali e le varianti in un unico file JSON, importa
                correzioni <code className="font-mono-tabular text-slate-200">.patch.json</code>{' '}
                proposte dalla community o genera direttamente il modulo TypeScript pronto per il
                repository GitHub.
              </p>
            </div>
            <div className="text-xs font-mono-tabular text-slate-400 whitespace-nowrap">
              {modifiedCount} modificati/varianti · {approvedCount} approvati
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 rounded-lg bg-[#0E131D] border border-white/[0.08] flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-100">
                  Importa Patch o Backup (.json)
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Carica una proposta di correzione <span className="font-mono-tabular">.patch.json</span>{' '}
                  o ripristina un backup completo di Ferro Motion.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#161E2E] border border-white/[0.12] text-slate-100 hover:border-amber-500/60 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-amber-400" />
                <span>Seleziona file JSON</span>
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#0E131D] border border-white/[0.08] flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-100">
                  Esporta Backup Completo
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Esporta tutte le varianti personalizzate, i fotogrammi chiave, gli stati QA e gli
                  hash di rilascio in formato portabile.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#161E2E] border border-white/[0.12] text-slate-100 hover:border-amber-500/60 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Scarica backup (.json)</span>
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#0E131D] border border-amber-500/35 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-amber-300">
                  Pubblica su GitHub (Drop-in .ts)
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Sostituisci{' '}
                  <span className="font-mono-tabular text-slate-200">
                    src/exercises/verifiedMotionOverrides.ts
                  </span>{' '}
                  e fai <span className="font-mono-tabular text-slate-200">git push</span> su{' '}
                  <span className="font-mono-tabular text-slate-200">main</span> per aggiornare
                  automaticamente gli embed GymEngine.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateCommit}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md bg-amber-500 text-[#090C12] hover:bg-amber-400 transition-colors cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Genera verifiedMotionOverrides.ts</span>
              </button>
            </div>
          </div>

          {importFeedback && (
            <div
              className={`px-4 py-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-3 ${
                importFeedback.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              }`}
            >
              <span>{importFeedback.message}</span>
              {importFeedback.focusId && (
                <button
                  type="button"
                  onClick={() => onInspectExercise(importFeedback.focusId!)}
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  <span>Apri in Editor 3D</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {commitPreview && (
            <div className="rounded-lg bg-[#0E131D] border border-white/[0.1] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0B0F17] flex items-center justify-between gap-3">
                <span className="font-mono-tabular text-xs text-slate-200">
                  src/exercises/verifiedMotionOverrides.ts
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCommit}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border border-white/[0.12] text-slate-200 hover:border-amber-500/50 cursor-pointer"
                  >
                    {copiedCommit ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copiato</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copia</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCommit}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded bg-amber-500 text-[#090C12] hover:bg-amber-400 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Scarica .ts</span>
                  </button>
                </div>
              </div>
              <pre className="p-4 text-[11px] font-mono-tabular text-slate-300 max-h-64 overflow-auto leading-relaxed">
                {commitPreview}
              </pre>
            </div>
          )}
        </section>

        {/* Modular Architecture */}
        <section className="space-y-4 pt-6 border-t border-white/[0.08]">
          <div className="flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-amber-400" />
            <h2 className="text-lg font-display font-semibold text-slate-100">
              Struttura modulare del progetto
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {MODULES.map((m) => (
              <div
                key={m.name}
                className="p-4 rounded-lg bg-[#0E131D] border border-white/[0.08] space-y-1"
              >
                <div className="font-mono-tabular text-xs font-semibold text-amber-400">
                  src/{m.name}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{m.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* License Separation Matrix */}
        <section className="space-y-4 pt-6 border-t border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-400" />
            <h2 className="text-lg font-display font-semibold text-slate-100">
              Licenze e attribuzione BodyParts3D
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
            Il file <code className="font-mono-tabular text-slate-200">LICENSE</code> (MIT) nella
            radice del repository copre il codice originale, mentre{' '}
            <code className="font-mono-tabular text-slate-200">public/models/ATTRIBUTION.md</code>{' '}
            preserva integralmente licenza e crediti di BodyParts3D (CC BY-SA 2.1 Japan).
          </p>

          <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-lg bg-[#0E131D] overflow-hidden">
            {LICENSES.map((row) => (
              <div
                key={row.layer}
                className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
              >
                <div className="md:col-span-4 text-xs font-semibold text-slate-100">
                  {row.layer}
                </div>
                <div className="md:col-span-3 font-mono-tabular text-xs text-amber-300">
                  {row.license}
                </div>
                <div className="md:col-span-5 text-xs text-slate-400 leading-relaxed">
                  {row.notes}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Roadmap */}
        <section className="space-y-4 pt-6 border-t border-white/[0.08]">
          <h2 className="text-lg font-display font-semibold text-slate-100">
            Roadmap di sviluppo
          </h2>
          <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded-lg bg-[#0E131D]">
            {ROADMAP.map((step) => (
              <div
                key={step.phase}
                className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-tabular text-amber-400 font-semibold">
                    {step.phase}.
                  </span>
                  <span className="text-slate-200 font-medium">{step.title}</span>
                </div>
                <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                  {step.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
