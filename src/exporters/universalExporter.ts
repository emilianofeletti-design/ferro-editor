import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import {
  createAnatomyAtlasRig,
  loadAnatomyAtlasCache,
  updateAnatomyAtlasRig,
} from '../anatomy/anatomyAtlas3d';
import type { ExercisePose3D } from '../core/exercisePoseSolver';
import { getTotalTempoDuration, solveMotionPose3D } from '../core/motionEditorEngine';
import {
  DEFAULT_ANATOMY_CONFIG,
  type AnatomyConfig,
  type CameraPresetId,
  type ExportJobConfig,
  type MotionExerciseRecord,
} from '../types/motion';
import {
  buildFerroAnimationPackage,
  buildStandaloneAnimationHtml,
  slugifyAnimationId,
} from './animationPackage';
import { getSupportedWebMMimeType, triggerBlobDownload } from './animationWebglExporter';

export function computeCameraForPreset(
  pose: ExercisePose3D,
  preset: CameraPresetId
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const t = new THREE.Vector3(pose.cameraTarget.x, pose.cameraTarget.y, pose.cameraTarget.z);
  const d = pose.cameraDist;
  const isSupine = pose.orientation === 'supine' || pose.orientation === 'prone';

  switch (preset) {
    case 'front':
      return {
        pos: new THREE.Vector3(t.x + d * 1.05, t.y + 0.16, t.z),
        target: t,
      };
    case 'side':
      return {
        pos: new THREE.Vector3(t.x, t.y + 0.14, t.z + d * 1.08),
        target: t,
      };
    case 'back':
      return {
        pos: new THREE.Vector3(t.x - d * 1.05, t.y + 0.24, t.z + 0.18),
        target: t,
      };
    case 'top':
      return {
        pos: new THREE.Vector3(t.x + d * 0.45, t.y + d * 0.92, t.z + d * 0.52),
        target: t,
      };
    case 'hero':
    default:
      return {
        pos: new THREE.Vector3(
          t.x + d * (isSupine ? -0.42 : 0.62),
          t.y + (isSupine ? 0.72 : 0.32),
          d * (isSupine ? 0.84 : 0.74)
        ),
        target: t,
      };
  }
}

/**
 * Minimal zero-dependency ZIP (Store mode) archive builder for PNG image sequences.
 */
function createZipBlob(files: { name: string; data: Uint8Array }[]): Blob {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (bytes: Uint8Array): number => {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };

  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);
    const size = file.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, file.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + file.data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const toSafeBuffer = (u: Uint8Array): ArrayBuffer =>
    u.byteOffset === 0 && u.byteLength === u.buffer.byteLength
      ? (u.buffer as ArrayBuffer)
      : (u.slice().buffer as ArrayBuffer);

  const blobParts: BlobPart[] = [
    ...localParts.map(toSafeBuffer),
    ...centralParts.map(toSafeBuffer),
    toSafeBuffer(eocd),
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

interface OffscreenStudio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rig: ReturnType<typeof createAnatomyAtlasRig>;
  renderAt: (u: number) => void;
  dispose: () => void;
}

async function createOffscreenStudio(
  record: MotionExerciseRecord,
  config: ExportJobConfig,
  baseAnatomy: AnatomyConfig
): Promise<OffscreenStudio> {
  const cache = await loadAnatomyAtlasCache();
  const transparent = config.backgroundMode === 'transparent';

  const anatomy: AnatomyConfig = {
    ...baseAnatomy,
    displayMode: config.displayMode,
    showEquipment: config.showEquipment,
    showPrimaryMuscles: config.highlightMode !== 'neutral',
    showSecondaryMuscles: config.highlightMode === 'primary_secondary',
  };

  const width = Math.max(128, Math.round(config.width / 2) * 2);
  const height = Math.max(128, Math.round(config.height / 2) * 2);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: transparent,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  if (transparent) {
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
  } else {
    const bgHex =
      config.backgroundMode === 'light'
        ? '#F1F5F9'
        : config.backgroundMode === 'custom'
          ? config.customBgColor
          : '#090C12';
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 5.5, 13);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight('#CBD5E1', '#1E293B', 0.9);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#FFF5E6', 1.65);
  keyLight.position.set(2.8, 4.2, 3.2);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#60A5FA', 0.72);
  rimLight.position.set(-2.6, 2.4, -2.8);
  scene.add(rimLight);

  let floorMesh: THREE.Mesh | null = null;
  if (!transparent) {
    const floorColor = config.backgroundMode === 'light' ? '#E2E8F0' : '#0E131D';
    floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.88, metalness: 0.08 })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    scene.add(floorMesh);
  }

  const rig = createAnatomyAtlasRig(cache);
  scene.add(rig.root);

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
  const { pose: initPose } = solveMotionPose3D(record.exercise, 0, {
    sourcePoseId: record.sourcePoseId,
    overrides: record.overrides,
    anatomy,
  });
  const camSpec = computeCameraForPreset(initPose, config.cameraPreset);
  camera.position.copy(camSpec.pos);
  camera.lookAt(camSpec.target);

  const renderAt = (u: number) => {
    const { pose } = solveMotionPose3D(record.exercise, u, {
      sourcePoseId: record.sourcePoseId,
      overrides: record.overrides,
      anatomy,
    });
    updateAnatomyAtlasRig(rig, pose, record.exercise, anatomy.displayMode, null, anatomy);
    renderer.render(scene, camera);
  };

  const dispose = () => {
    scene.remove(rig.root);
    rig.dispose();
    if (floorMesh) {
      floorMesh.geometry.dispose();
      (floorMesh.material as THREE.Material).dispose();
    }
    envRT.dispose();
    renderer.dispose();
  };

  return { renderer, scene, camera, rig, renderAt, dispose };
}

async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Impossibile codificare ${mimeType}`))),
      mimeType,
      quality
    );
  });
}

function assignUniqueNames(root: THREE.Object3D): void {
  const used = new Set<string>();
  let seq = 0;
  root.traverse((obj) => {
    if (!obj.name || used.has(obj.name)) {
      const base = obj.name || `node_${seq}`;
      let candidate = base;
      while (used.has(candidate)) {
        seq += 1;
        candidate = `${base}_${seq}`;
      }
      obj.name = candidate;
    }
    used.add(obj.name);
  });
}

function hasDelta(values: number[], stride: number, eps = 1e-4): boolean {
  if (values.length <= stride) return false;
  for (let i = stride; i < values.length; i += stride) {
    for (let k = 0; k < stride; k++) {
      if (Math.abs(values[i + k] - values[k]) > eps) return true;
    }
  }
  return false;
}

export async function exportMotionRecord(
  record: MotionExerciseRecord,
  config: ExportJobConfig,
  anatomy: AnatomyConfig = DEFAULT_ANATOMY_CONFIG,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; filename: string; actualFormatNote?: string }> {
  const slug = slugifyAnimationId(record.exercise.id || record.exercise.name);
  const durationSec = config.durationSec || getTotalTempoDuration(record.overrides.tempo);

  // 1. JSON (includes overrides, QA status, version, and license separation)
  if (config.format === 'json') {
    onProgress?.(40);
    const frameCount = Math.max(16, Math.min(90, Math.round(durationSec * config.fps)));
    const keyframes = [];
    for (let i = 0; i <= frameCount; i++) {
      const u = i / frameCount;
      const { pose } = solveMotionPose3D(record.exercise, u >= 1 ? 0 : u, {
        sourcePoseId: record.sourcePoseId,
        overrides: record.overrides,
        anatomy,
      });
      keyframes.push({ t: Number((u * durationSec).toFixed(4)), p: Number(u.toFixed(4)), pose });
    }
    const payload = {
      schemaVersion: 'ferro.motion.v2',
      generator: 'Ferro Motion Open Source',
      licenses: {
        code: 'MIT',
        biomechanicalDefinitions: 'MIT / Open Spec',
        derivedAnatomy: 'CC BY-SA 2.1 Japan (BodyParts3D, © DBCLS)',
      },
      exercise: {
        id: record.exercise.id,
        name: record.exercise.name,
        primaryMuscle: record.exercise.primaryMuscle,
        secondaryMuscles: record.exercise.secondaryMuscles,
        movementPattern: record.exercise.movementPattern,
        equipment: record.exercise.equipment,
        resistanceProfile: record.exercise.resistanceProfile,
      },
      lineage: {
        sourcePoseId: record.sourcePoseId,
        parentExerciseId: record.parentExerciseId ?? null,
        variantLabel: record.variantLabel ?? null,
      },
      quality: {
        version: record.version,
        status: record.status,
        reviewerNote: record.reviewerNote,
        updatedAtIso: record.updatedAtIso,
        auditPassed: record.lastAudit?.passed ?? null,
      },
      overrides: record.overrides,
      anatomy,
      durationSec,
      fps: config.fps,
      frameCount,
      keyframes,
    };
    onProgress?.(100);
    return {
      blob: new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      filename: `${slug}_v${record.version}.json`,
    };
  }

  // 2. HTML Standalone interactive viewer (preserves full custom overrides, tempo & anatomy)
  if (config.format === 'html') {
    onProgress?.(50);
    const pkg = buildFerroAnimationPackage(record.exercise, {
      durationSec,
      frameCount: 36,
      poseSolver: (p) =>
        solveMotionPose3D(record.exercise, p, {
          sourcePoseId: record.sourcePoseId,
          overrides: record.overrides,
          anatomy,
        }).pose,
    });
    const html = buildStandaloneAnimationHtml(pkg);
    onProgress?.(100);
    return {
      blob: new Blob([html], { type: 'text/html;charset=utf-8' }),
      filename: `${slug}_viewer.html`,
    };
  }

  // 3. GLB Animated 3D Model
  if (config.format === 'glb') {
    onProgress?.(15);
    const cache = await loadAnatomyAtlasCache();
    const rig = createAnatomyAtlasRig(cache);
    const exportAnatomy: AnatomyConfig = {
      ...anatomy,
      displayMode: config.displayMode,
      showEquipment: config.showEquipment,
      showPrimaryMuscles: config.highlightMode !== 'neutral',
      showSecondaryMuscles: config.highlightMode === 'primary_secondary',
    };
    try {
      const frameCount = 36;
      const { pose: initPose } = solveMotionPose3D(record.exercise, 0, {
        sourcePoseId: record.sourcePoseId,
        overrides: record.overrides,
        anatomy: exportAnatomy,
      });
      updateAnatomyAtlasRig(
        rig,
        initPose,
        record.exercise,
        exportAnatomy.displayMode,
        null,
        exportAnatomy
      );
      assignUniqueNames(rig.root);

      const propCandidates = new Set<THREE.Object3D>();
      const propRoots: THREE.Object3D[] = [
        rig.barGroup,
        rig.ezBarGroup,
        rig.dbLeft,
        rig.dbRight,
        rig.benchGroup,
        rig.sledMesh,
        ...rig.cableLines,
        ...rig.pulleyKnobs,
        rig.machinesRig.group,
      ];
      for (const pr of propRoots) {
        pr.traverse((child) => {
          if (child.visible) propCandidates.add(child);
        });
      }

      const times: number[] = [];
      const boneSamples = rig.bones.map(() => ({
        pos: [] as number[],
        quat: [] as number[],
        scale: [] as number[],
      }));
      const propSamples = new Map<
        THREE.Object3D,
        { pos: number[]; quat: number[]; scale: number[] }
      >();
      propCandidates.forEach((obj) => propSamples.set(obj, { pos: [], quat: [], scale: [] }));

      const tmpPos = new THREE.Vector3();
      const tmpQuat = new THREE.Quaternion();
      const tmpScale = new THREE.Vector3();

      for (let i = 0; i <= frameCount; i++) {
        const u = i / frameCount;
        times.push(u * durationSec);
        const { pose } = solveMotionPose3D(record.exercise, u >= 1 ? 0 : u, {
          sourcePoseId: record.sourcePoseId,
          overrides: record.overrides,
          anatomy: exportAnatomy,
        });
        updateAnatomyAtlasRig(
          rig,
          pose,
          record.exercise,
          exportAnatomy.displayMode,
          null,
          exportAnatomy
        );

        rig.bones.forEach((bone, bIdx) => {
          bone.matrix.decompose(tmpPos, tmpQuat, tmpScale);
          boneSamples[bIdx].pos.push(tmpPos.x, tmpPos.y, tmpPos.z);
          boneSamples[bIdx].quat.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
          boneSamples[bIdx].scale.push(tmpScale.x, tmpScale.y, tmpScale.z);
        });
        propSamples.forEach((buf, obj) => {
          buf.pos.push(obj.position.x, obj.position.y, obj.position.z);
          buf.quat.push(obj.quaternion.x, obj.quaternion.y, obj.quaternion.z, obj.quaternion.w);
          buf.scale.push(obj.scale.x, obj.scale.y, obj.scale.z);
        });
        onProgress?.(15 + Math.round((i / frameCount) * 60));
      }

      updateAnatomyAtlasRig(
        rig,
        initPose,
        record.exercise,
        exportAnatomy.displayMode,
        null,
        exportAnatomy
      );
      rig.bones.forEach((bone) => {
        bone.matrix.decompose(bone.position, bone.quaternion, bone.scale);
        bone.matrixAutoUpdate = true;
        bone.updateMatrix();
      });
      rig.root.updateMatrixWorld(true);

      const tracks: THREE.KeyframeTrack[] = [];
      rig.bones.forEach((bone, bIdx) => {
        const s = boneSamples[bIdx];
        tracks.push(new THREE.VectorKeyframeTrack(`${bone.name}.position`, times, s.pos));
        tracks.push(new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, s.quat));
        if (hasDelta(s.scale, 3, 1e-3)) {
          tracks.push(new THREE.VectorKeyframeTrack(`${bone.name}.scale`, times, s.scale));
        }
      });
      propSamples.forEach((s, obj) => {
        if (hasDelta(s.pos, 3))
          tracks.push(new THREE.VectorKeyframeTrack(`${obj.name}.position`, times, s.pos));
        if (hasDelta(s.quat, 4))
          tracks.push(new THREE.QuaternionKeyframeTrack(`${obj.name}.quaternion`, times, s.quat));
        if (hasDelta(s.scale, 3))
          tracks.push(new THREE.VectorKeyframeTrack(`${obj.name}.scale`, times, s.scale));
      });

      const clip = new THREE.AnimationClip(slug, durationSec, tracks);
      const exporter = new GLTFExporter();
      const glbBuffer = (await exporter.parseAsync(rig.root, {
        binary: true,
        trs: true,
        onlyVisible: true,
        animations: [clip],
      })) as ArrayBuffer;
      onProgress?.(100);
      return {
        blob: new Blob([glbBuffer], { type: 'model/gltf-binary' }),
        filename: `${slug}_v${record.version}.glb`,
      };
    } finally {
      rig.dispose();
    }
  }

  // 4. Transparent PNG keyframe snapshot (peak stretch pose)
  if (config.format === 'png_transparent') {
    const studio = await createOffscreenStudio(
      record,
      { ...config, backgroundMode: 'transparent' },
      anatomy
    );
    try {
      onProgress?.(50);
      studio.renderAt(0.25);
      const blob = await canvasToBlob(studio.renderer.domElement, 'image/png');
      onProgress?.(100);
      return {
        blob,
        filename: `${slug}_${config.width}x${config.height}_transparent.png`,
      };
    } finally {
      studio.dispose();
    }
  }

  // 5. WebP lightweight preview strip (6-frame horizontal sprite preview in WebP)
  if (config.format === 'webp') {
    const studio = await createOffscreenStudio(record, config, anatomy);
    try {
      const stripFrames = 6;
      const cellW = Math.min(320, config.width);
      const cellH = Math.min(320, config.height);
      const stripCanvas = document.createElement('canvas');
      stripCanvas.width = cellW * stripFrames;
      stripCanvas.height = cellH;
      const ctx = stripCanvas.getContext('2d');
      for (let i = 0; i < stripFrames; i++) {
        const u = i / stripFrames;
        studio.renderAt(u);
        ctx?.drawImage(studio.renderer.domElement, i * cellW, 0, cellW, cellH);
        onProgress?.(Math.round(((i + 1) / stripFrames) * 90));
      }
      const blob = await canvasToBlob(stripCanvas, 'image/webp', 0.88);
      onProgress?.(100);
      return {
        blob,
        filename: `${slug}_preview_strip.webp`,
        actualFormatNote: 'Striscia anteprima WebP 6 fotogrammi ottimizzata per il web.',
      };
    } finally {
      studio.dispose();
    }
  }

  // 6. PNG Image Sequence (ZIP archive)
  if (config.format === 'png_sequence') {
    const studio = await createOffscreenStudio(record, config, anatomy);
    try {
      const totalFrames = Math.max(8, Math.min(180, Math.round(durationSec * config.fps)));
      const files: { name: string; data: Uint8Array }[] = [];
      for (let i = 0; i < totalFrames; i++) {
        const u = i / totalFrames;
        studio.renderAt(u);
        const pngBlob = await canvasToBlob(studio.renderer.domElement, 'image/png');
        const buf = new Uint8Array(await pngBlob.arrayBuffer());
        const frameNum = String(i).padStart(3, '0');
        files.push({ name: `${slug}_frame_${frameNum}.png`, data: buf });
        onProgress?.(Math.round(((i + 1) / totalFrames) * 92));
      }
      const zipBlob = createZipBlob(files);
      onProgress?.(100);
      return {
        blob: zipBlob,
        filename: `${slug}_frames_${config.width}x${config.height}_${config.fps}fps.zip`,
      };
    } finally {
      studio.dispose();
    }
  }

  // 7. MP4 H.264 (Primary GymEngine format: 480x480 @ 20 fps via WebCodecs + mp4-muxer, with MediaRecorder fallback)
  if (config.format === 'mp4') {
    const width = Math.max(128, Math.round(config.width / 2) * 2);
    const height = Math.max(128, Math.round(config.height / 2) * 2);
    const fps = Math.max(10, Math.min(60, config.fps));
    const totalFrames = Math.max(12, Math.round(durationSec * fps));
    const studio = await createOffscreenStudio(
      record,
      { ...config, width, height, backgroundMode: config.backgroundMode === 'transparent' ? 'dark' : config.backgroundMode },
      anatomy
    );

    try {
      const canUseWebCodecs =
        typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

      if (canUseWebCodecs) {
        const codecCandidates = ['avc1.42001f', 'avc1.42E01E', 'avc1.4D001F'];
        let chosenCodec: string | null = null;
        for (const codec of codecCandidates) {
          try {
            const support = await VideoEncoder.isConfigSupported({
              codec,
              width,
              height,
              bitrate: Math.max(800_000, Math.round(width * height * fps * 0.28)),
              framerate: fps,
            });
            if (support.supported) {
              chosenCodec = codec;
              break;
            }
          } catch {
            // Try next H.264 profile
          }
        }

        if (chosenCodec) {
          const target = new ArrayBufferTarget();
          const muxer = new Muxer({
            target,
            video: {
              codec: 'avc',
              width,
              height,
            },
            fastStart: 'in-memory',
          });

          let encoderError: Error | null = null;
          const encoder = new VideoEncoder({
            output: (chunk, meta) => {
              muxer.addVideoChunk(chunk, meta);
            },
            error: (err) => {
              encoderError = err instanceof Error ? err : new Error(String(err));
            },
          });

          encoder.configure({
            codec: chosenCodec,
            width,
            height,
            bitrate: Math.max(800_000, Math.round(width * height * fps * 0.28)),
            framerate: fps,
          });

          const frameDurationUs = Math.round(1_000_000 / fps);
          for (let i = 0; i < totalFrames; i++) {
            if (encoderError) throw encoderError;
            const u = i / totalFrames;
            studio.renderAt(u);
            const vf = new VideoFrame(studio.renderer.domElement, {
              timestamp: i * frameDurationUs,
              duration: frameDurationUs,
            });
            encoder.encode(vf, { keyFrame: i % Math.max(10, fps) === 0 });
            vf.close();
            onProgress?.(Math.round(((i + 1) / totalFrames) * 90));
            // Yield occasionally so browser UI remains responsive during batch exports
            if (i % 6 === 0) {
              await new Promise((r) => setTimeout(r, 0));
            }
          }

          await encoder.flush();
          encoder.close();
          muxer.finalize();
          onProgress?.(100);

          const mp4Blob = new Blob([target.buffer], { type: 'video/mp4' });
          return {
            blob: mp4Blob,
            filename: `${slug}_${width}x${height}_${fps}fps.mp4`,
          };
        }
      }

      // Graceful fallback to MediaRecorder (MP4 if supported, else WebM)
      const fallbackMime =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4')
          ? 'video/mp4'
          : getSupportedWebMMimeType();

      if (!fallbackMime) {
        throw new Error('Encoder video MP4/WebM non disponibile in questo browser.');
      }

      const stream = studio.renderer.domElement.captureStream(fps);
      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream, {
        mimeType: fallbackMime,
        videoBitsPerSecond: 2_500_000,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const finished = new Promise<Blob>((resolve) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: fallbackMime }));
      });
      rec.start();
      const stepMs = 1000 / fps;
      for (let i = 0; i < totalFrames; i++) {
        studio.renderAt(i / totalFrames);
        onProgress?.(Math.round(((i + 1) / totalFrames) * 95));
        await new Promise((r) => setTimeout(r, stepMs));
      }
      rec.stop();
      stream.getTracks().forEach((t) => t.stop());
      const blob = await finished;
      onProgress?.(100);
      const ext = fallbackMime.includes('mp4') ? 'mp4' : 'webm';
      return {
        blob,
        filename: `${slug}_${width}x${height}_${fps}fps.${ext}`,
        actualFormatNote:
          ext === 'webm'
            ? 'WebCodecs H.264 non attivo nel browser corrente: esportato in WebM.'
            : undefined,
      };
    } finally {
      studio.dispose();
    }
  }

  // 8. WebM Video
  const webmMime = getSupportedWebMMimeType();
  if (!webmMime) {
    throw new Error('Registrazione WebM non supportata in questo browser.');
  }
  const studio = await createOffscreenStudio(record, config, anatomy);
  try {
    const fps = Math.max(10, Math.min(60, config.fps));
    const totalFrames = Math.max(12, Math.round(durationSec * fps));
    const stream = studio.renderer.domElement.captureStream(fps);
    const chunks: BlobPart[] = [];
    const rec = new MediaRecorder(stream, {
      mimeType: webmMime,
      videoBitsPerSecond: 3_000_000,
    });
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    const finished = new Promise<Blob>((resolve) => {
      rec.onstop = () => resolve(new Blob(chunks, { type: webmMime }));
    });
    rec.start();
    const stepMs = 1000 / fps;
    for (let i = 0; i < totalFrames; i++) {
      studio.renderAt(i / totalFrames);
      onProgress?.(Math.round(((i + 1) / totalFrames) * 95));
      await new Promise((r) => setTimeout(r, stepMs));
    }
    rec.stop();
    stream.getTracks().forEach((t) => t.stop());
    const blob = await finished;
    onProgress?.(100);
    return {
      blob,
      filename: `${slug}_${config.width}x${config.height}_${fps}fps.webm`,
    };
  } finally {
    studio.dispose();
  }
}

export interface GymEngineManifestItem {
  id: string;
  sourcePoseId: string;
  parentExerciseId: string | null;
  name: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  movementPattern: string;
  resistanceProfile: string;
  version: string;
  status: string;
  hash: string;
  file: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  updatedAtIso: string;
}

/**
 * Generates a single GymEngine release ZIP containing all rendered exercise videos/assets
 * plus a versioned `manifest.json` and BodyParts3D attribution notice.
 */
export async function exportGymEngineBundleZip(
  records: MotionExerciseRecord[],
  config: ExportJobConfig,
  anatomy: AnatomyConfig,
  computeHash: (rec: MotionExerciseRecord) => string,
  onProgress?: (info: {
    currentName: string;
    itemIndex: number;
    itemTotal: number;
    itemPct: number;
  }) => void
): Promise<{ blob: Blob; filename: string; exportedHashes: Record<string, string> }> {
  const files: { name: string; data: Uint8Array }[] = [];
  const manifestItems: GymEngineManifestItem[] = [];
  const exportedHashes: Record<string, string> = {};

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    onProgress?.({
      currentName: rec.exercise.name,
      itemIndex: i + 1,
      itemTotal: records.length,
      itemPct: 5,
    });
    const res = await exportMotionRecord(rec, config, anatomy, (pct) => {
      onProgress?.({
        currentName: rec.exercise.name,
        itemIndex: i + 1,
        itemTotal: records.length,
        itemPct: pct,
      });
    });

    const bytes = new Uint8Array(await res.blob.arrayBuffer());
    const relPath = `assets/${res.filename}`;
    files.push({ name: relPath, data: bytes });

    const hash = computeHash(rec);
    exportedHashes[rec.exercise.id] = hash;
    manifestItems.push({
      id: rec.exercise.id,
      sourcePoseId: rec.sourcePoseId,
      parentExerciseId: rec.parentExerciseId ?? null,
      name: rec.exercise.name,
      primaryMuscle: rec.exercise.primaryMuscle,
      secondaryMuscles: rec.exercise.secondaryMuscles,
      equipment: rec.exercise.equipment,
      movementPattern: rec.exercise.movementPattern,
      resistanceProfile: rec.exercise.resistanceProfile,
      version: rec.version,
      status: rec.status,
      hash,
      file: relPath,
      durationSec: config.durationSec || getTotalTempoDuration(rec.overrides.tempo),
      width: config.width,
      height: config.height,
      fps: config.fps,
      updatedAtIso: rec.updatedAtIso,
    });
  }

  const encoder = new TextEncoder();
  const manifestPayload = {
    schemaVersion: 'ferro.motion.gymengine.manifest.v1',
    generatedAtIso: new Date().toISOString(),
    exportConfig: {
      format: config.format,
      width: config.width,
      height: config.height,
      fps: config.fps,
      cameraPreset: config.cameraPreset,
      backgroundMode: config.backgroundMode,
      displayMode: config.displayMode,
    },
    licenses: {
      generatorCode: 'MIT',
      biomechanicalSpecs: 'MIT',
      derivedAnatomyRenders: 'CC BY-SA 2.1 Japan (BodyParts3D, © DBCLS)',
    },
    count: manifestItems.length,
    exercises: manifestItems,
  };
  files.push({
    name: 'manifest.json',
    data: encoder.encode(JSON.stringify(manifestPayload, null, 2)),
  });
  files.push({
    name: 'ATTRIBUTION.txt',
    data: encoder.encode(
      [
        'Ferro Motion — GymEngine Release Package',
        'Original source code & biomechanical specs: MIT License',
        'Derived anatomical meshes/renders: BodyParts3D (© The Database Center for Life Science, DBCLS)',
        'License: CC BY-SA 2.1 Japan (https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en)',
      ].join('\n')
    ),
  });

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const blob = createZipBlob(files);
  return {
    blob,
    filename: `ferro_motion_gymengine_${config.format}_${stamp}.zip`,
    exportedHashes,
  };
}

export { triggerBlobDownload };
