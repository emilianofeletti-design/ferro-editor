import fs from 'node:fs';
import path from 'node:path';
import { buildPublishedCatalog, computeRecordHash } from '../src/core/catalogStore';
import type { ApprovalStatus } from '../src/types/motion';

export interface CatalogIndexExerciseEntry {
  id: string;
  name: string;
  status: ApprovalStatus;
  version: string;
  hash: string;
  embedAvailable: boolean;
}

export interface CatalogIndexFile {
  schemaVersion: 'ferro.catalog.index.v1';
  generatedAtIso: string;
  exercises: CatalogIndexExerciseEntry[];
}

function main() {
  const published = buildPublishedCatalog();
  const payload: CatalogIndexFile = {
    schemaVersion: 'ferro.catalog.index.v1',
    generatedAtIso: new Date().toISOString(),
    exercises: published.map((rec) => ({
      id: rec.exercise.id,
      name: rec.exercise.name,
      status: rec.status,
      version: rec.version,
      hash: computeRecordHash(rec),
      embedAvailable: rec.exercise.embedAvailable !== false,
    })),
  };

  const distDir = path.resolve(process.cwd(), 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const outPath = path.join(distDir, 'catalog-index.json');
  fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  const availableCount = payload.exercises.filter((e) => e.embedAvailable).length;
  console.log(
    `Generated dist/catalog-index.json (${payload.exercises.length} exercises, ${availableCount} embedAvailable)`
  );
}

main();
