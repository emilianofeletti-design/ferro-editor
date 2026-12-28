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
  videoUrl: string | null;
  posterUrl: string | null;
}

export interface CatalogIndexFile {
  schemaVersion: 'ferro.catalog.index.v1';
  generatedAtIso: string;
  exercises: CatalogIndexExerciseEntry[];
}

function main() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const mediaDir = path.join(distDir, 'media');
  fs.mkdirSync(distDir, { recursive: true });

  const published = buildPublishedCatalog();
  const payload: CatalogIndexFile = {
    schemaVersion: 'ferro.catalog.index.v1',
    generatedAtIso: new Date().toISOString(),
    exercises: published.map((rec) => {
      const id = rec.exercise.id;
      const hasMp4 = fs.existsSync(path.join(mediaDir, `${id}.mp4`));
      const hasWebp = fs.existsSync(path.join(mediaDir, `${id}.webp`));
      return {
        id,
        name: rec.exercise.name,
        status: rec.status,
        version: rec.version,
        hash: computeRecordHash(rec),
        embedAvailable: rec.exercise.embedAvailable !== false,
        videoUrl: hasMp4 ? `media/${id}.mp4` : null,
        posterUrl: hasWebp ? `media/${id}.webp` : null,
      };
    }),
  };

  const outPath = path.join(distDir, 'catalog-index.json');
  fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  const availableCount = payload.exercises.filter((e) => e.embedAvailable).length;
  const videoCount = payload.exercises.filter((e) => e.videoUrl !== null).length;
  const posterCount = payload.exercises.filter((e) => e.posterUrl !== null).length;
  console.log(
    `Generated dist/catalog-index.json (${payload.exercises.length} exercises, ${availableCount} embedAvailable, ${videoCount} videos, ${posterCount} posters)`
  );
}

main();
