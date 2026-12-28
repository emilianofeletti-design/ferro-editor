import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Loader2 } from 'lucide-react';
import {
  ATLAS_GROUP_TO_FERRO_MUSCLE,
  createAnatomyAtlasRig,
  isAnatomyAtlasReady,
  loadAnatomyAtlasCache,
  updateAnatomyAtlasRig,
  type AnatomyAtlasRig,
} from '../anatomy/anatomyAtlas3d';
import type { ExercisePose3D, Vec3 } from '../core/exercisePoseSolver';
import { getTotalTempoDuration, solveMotionPose3D } from '../core/motionEditorEngine';
import { computeCameraForPreset } from '../core/cameraPresets';
import {
  DEFAULT_MOTION_OVERRIDES,
  type AnatomyConfig,
  type CameraPresetId,
  type GizmoHandleId,
  type MotionExerciseRecord,
} from '../types/motion';

declare global {
  interface Window {
    __ferroCapture?: {
      isReady: () => boolean;
      getDurationSec: () => number;
      renderFrameDataUrl: (u: number) => string;
    };
    __ferroSelectExercise?: (id: string) => boolean;
  }
}

export interface LiveTelemetrySnapshot {
  phase: 'eccentric' | 'bottom_pause' | 'concentric' | 'top_pause';
  primaryJointKey: string;
  primaryAngleDeg: number;
  tensionPct: number;
  stretchPct: number;
  totalDurationSec: number;
}

interface MotionViewport3DProps {
  record: MotionExerciseRecord;
  anatomy: AnatomyConfig;
  cameraPreset: CameraPresetId;
  cameraResetNonce: number;
  playing: boolean;
  playbackSpeed: number;
  timelineU: number;
  showTrajectory: boolean;
  showFramingGuide?: boolean;
  showBeforeGhost?: boolean;
  enableGizmos?: boolean;
  highlightedGroup: string | null;
  onSelectMuscleGroup?: (atlasGroup: string | null, muscleLabel: string | null) => void;
  onGizmoDrag?: (handle: GizmoHandleId, deltaX: number, deltaY: number) => void;
  onTimelineChange?: (u: number) => void;
  onTelemetryChange?: (snapshot: LiveTelemetrySnapshot) => void;
  isEmbed?: boolean;
  captureMode?: boolean;
  className?: string;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0D121A';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const step = size / 4;
    for (let i = 0; i <= 4; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.56)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper to write skeleton line-segment pairs into a pre-allocated Float32Array
 * for the translucent "Before" ghost comparison overlay (zero GC per frame).
 */
const GHOST_SEG_COUNT = 13;
function writeGhostSkeletonSegments(pose: ExercisePose3D, out: Float32Array): void {
  const pairs: [Vec3, Vec3][] = [
    [pose.pelvisCenter, pose.neckBase],
    [pose.neckBase, pose.head],
    [pose.shoulders.left, pose.shoulders.right],
    [pose.shoulders.left, pose.elbows.left],
    [pose.elbows.left, pose.wrists.left],
    [pose.shoulders.right, pose.elbows.right],
    [pose.elbows.right, pose.wrists.right],
    [pose.hips.left, pose.hips.right],
    [pose.hips.left, pose.knees.left],
    [pose.knees.left, pose.ankles.left],
    [pose.hips.right, pose.knees.right],
    [pose.knees.right, pose.ankles.right],
    [pose.wrists.left, pose.wrists.right],
  ];
  for (let i = 0; i < GHOST_SEG_COUNT; i++) {
    const [a, b] = pairs[i];
    const base = i * 6;
    out[base] = a.x;
    out[base + 1] = a.y;
    out[base + 2] = a.z;
    out[base + 3] = b.x;
    out[base + 4] = b.y;
    out[base + 5] = b.z;
  }
}

export const MotionViewport3D: React.FC<MotionViewport3DProps> = ({
  record,
  anatomy,
  cameraPreset,
  cameraResetNonce,
  playing,
  playbackSpeed,
  timelineU,
  showTrajectory,
  showFramingGuide = false,
  showBeforeGhost = false,
  enableGizmos = false,
  highlightedGroup,
  onSelectMuscleGroup,
  onGizmoDrag,
  onTimelineChange,
  onTelemetryChange,
  isEmbed = false,
  captureMode = false,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(() => !isAnatomyAtlasReady());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [activeGizmo, setActiveGizmo] = useState<GizmoHandleId | null>(null);

  const recordRef = useRef(record);
  const anatomyRef = useRef(anatomy);
  const playingRef = useRef(playing);
  const speedRef = useRef(playbackSpeed);
  const phaseRef = useRef(timelineU);
  const showTrailRef = useRef(showTrajectory);
  const showGhostRef = useRef(showBeforeGhost);
  const enableGizmosRef = useRef(enableGizmos);
  const highlightRef = useRef(highlightedGroup);
  const onSelectRef = useRef(onSelectMuscleGroup);
  const onGizmoDragRef = useRef(onGizmoDrag);
  const onTimelineRef = useRef(onTimelineChange);
  const onTelemetryRef = useRef(onTelemetryChange);
  const trailDirtyRef = useRef(true);

  const camTransitionRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
    active: false,
  });

  recordRef.current = record;
  anatomyRef.current = anatomy;
  playingRef.current = playing;
  speedRef.current = playbackSpeed;
  showTrailRef.current = showTrajectory;
  showGhostRef.current = showBeforeGhost;
  enableGizmosRef.current = enableGizmos;
  highlightRef.current = highlightedGroup;
  onSelectRef.current = onSelectMuscleGroup;
  onGizmoDragRef.current = onGizmoDrag;
  onTimelineRef.current = onTimelineChange;
  onTelemetryRef.current = onTelemetryChange;

  useEffect(() => {
    if (!playing || Math.abs(timelineU - phaseRef.current) > 0.025) {
      phaseRef.current = timelineU;
    }
  }, [timelineU, playing]);

  useEffect(() => {
    trailDirtyRef.current = true;
  }, [record.exercise.id, record.overrides, anatomy]);

  useEffect(() => {
    const { pose } = solveMotionPose3D(record.exercise, 0, {
      sourcePoseId: record.sourcePoseId,
      overrides: record.overrides,
      anatomy,
    });
    const cam = computeCameraForPreset(pose, cameraPreset);
    camTransitionRef.current = { pos: cam.pos, target: cam.target, active: true };
  }, [record.exercise.id, cameraPreset, cameraResetNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(180, container.clientWidth);
    const height = Math.max(180, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090C12');
    scene.fog = new THREE.Fog('#090C12', 5.2, 13.0);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
    const { pose: initPose } = solveMotionPose3D(recordRef.current.exercise, 0, {
      sourcePoseId: recordRef.current.sourcePoseId,
      overrides: recordRef.current.overrides,
      anatomy: anatomyRef.current,
    });
    const initCam = computeCameraForPreset(initPose, cameraPreset);
    camera.position.copy(initCam.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: captureMode,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const maxPixelRatio = captureMode ? 1 : isEmbed ? 1.5 : 2;
    renderer.setPixelRatio(
      captureMode ? 1 : isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxPixelRatio)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) setContextLost(true);
    };
    const onContextRestored = () => {
      if (!disposed) setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight('#CBD5E1', '#1E293B', 0.88);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E6', 1.65);
    keyLight.position.set(2.8, 4.2, 3.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -2.2;
      keyLight.shadow.camera.right = 2.2;
      keyLight.shadow.camera.top = 2.6;
      keyLight.shadow.camera.bottom = -1.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#60A5FA', 0.72);
    rimLight.position.set(-2.6, 2.4, -2.8);
    scene.add(rimLight);

    const floorTex = createStudioFloorTexture(
      isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy())
    );
    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.88,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.004;
    scene.add(contactShadow);

    // Trajectory path lines
    const trailSampleCount = 41;
    const trailLeftPositions = new Float32Array(trailSampleCount * 3);
    const trailRightPositions = new Float32Array(trailSampleCount * 3);
    const trailLeftGeo = new THREE.BufferGeometry();
    trailLeftGeo.setAttribute('position', new THREE.BufferAttribute(trailLeftPositions, 3));
    const trailRightGeo = new THREE.BufferGeometry();
    trailRightGeo.setAttribute('position', new THREE.BufferAttribute(trailRightPositions, 3));
    const trailMatL = new THREE.LineBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.85 });
    const trailMatR = new THREE.LineBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.85 });
    const trailLineL = new THREE.Line(trailLeftGeo, trailMatL);
    const trailLineR = new THREE.Line(trailRightGeo, trailMatR);
    scene.add(trailLineL, trailLineR);

    // "Before" Ghost Comparison Wireframe Skeleton (original unmodified pose)
    const ghostPositions = new Float32Array(GHOST_SEG_COUNT * 6);
    const ghostGeo = new THREE.BufferGeometry();
    ghostGeo.setAttribute('position', new THREE.BufferAttribute(ghostPositions, 3));
    const ghostMat = new THREE.LineBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    const ghostLines = new THREE.LineSegments(ghostGeo, ghostMat);
    ghostLines.renderOrder = 20;
    ghostLines.visible = false;
    scene.add(ghostLines);

    // Interactive 3D Drag Gizmo Handles (Hands/Bar, Pelvis, Feet)
    const gizmoGroup = new THREE.Group();
    const gizmoGeo = new THREE.OctahedronGeometry(0.052, 0);
    const ringGeo = new THREE.TorusGeometry(0.072, 0.007, 10, 28);
    const makeGizmoNode = (id: GizmoHandleId, hex: string) => {
      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.6,
        depthTest: false,
      });
      const core = new THREE.Mesh(gizmoGeo, mat);
      core.userData.gizmoId = id;
      core.renderOrder = 30;
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.rotation.x = Math.PI / 2;
      ring.renderOrder = 30;
      core.add(ring);
      gizmoGroup.add(core);
      return { mesh: core, mat };
    };
    const gizmoHands = makeGizmoNode('hands', '#F59E0B');
    const gizmoPelvis = makeGizmoNode('pelvis', '#38BDF8');
    const gizmoFeet = makeGizmoNode('feet', '#10B981');
    const gizmoMeshes = [gizmoHands.mesh, gizmoPelvis.mesh, gizmoFeet.mesh];
    gizmoGroup.visible = false;
    scene.add(gizmoGroup);

    const updateTrajectoryLines = () => {
      const rec = recordRef.current;
      const ana = anatomyRef.current;
      for (let i = 0; i < trailSampleCount; i++) {
        const u = i / (trailSampleCount - 1);
        const { pose } = solveMotionPose3D(rec.exercise, u >= 1 ? 0 : u, {
          sourcePoseId: rec.sourcePoseId,
          overrides: rec.overrides,
          anatomy: ana,
        });
        const idx = i * 3;
        trailLeftPositions[idx] = pose.wrists.left.x;
        trailLeftPositions[idx + 1] = pose.wrists.left.y;
        trailLeftPositions[idx + 2] = pose.wrists.left.z;
        trailRightPositions[idx] = pose.wrists.right.x;
        trailRightPositions[idx + 1] = pose.wrists.right.y;
        trailRightPositions[idx + 2] = pose.wrists.right.z;
      }
      trailLeftGeo.attributes.position.needsUpdate = true;
      trailRightGeo.attributes.position.needsUpdate = true;
      trailDirtyRef.current = false;
    };

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    controls.minDistance = 1.15;
    controls.maxDistance = 5.8;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    const onControlStart = () => {
      camTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Raycasting for both 3D Gizmo dragging and muscle click inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const dragHit = new THREE.Vector3();
    const prevDragPt = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    let draggingHandle: GizmoHandleId | null = null;
    let pointerDownPos = { x: 0, y: 0 };
    let rig: AnatomyAtlasRig | null = null;

    const setPointerNDC = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      setPointerNDC(ev);
      if (enableGizmosRef.current) {
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(gizmoMeshes, false);
        if (hits.length > 0) {
          const id = hits[0].object.userData.gizmoId as GizmoHandleId;
          draggingHandle = id;
          setActiveGizmo(id);
          controls.enabled = false;
          camera.getWorldDirection(camDir);
          dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), hits[0].object.position);
          if (raycaster.ray.intersectPlane(dragPlane, prevDragPt)) {
            renderer.domElement.setPointerCapture(ev.pointerId);
          }
          return;
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!draggingHandle) return;
      setPointerNDC(ev);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
        const dx = dragHit.x - prevDragPt.x;
        const dy = dragHit.y - prevDragPt.y;
        prevDragPt.copy(dragHit);
        if (Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4) {
          onGizmoDragRef.current?.(draggingHandle, dx, dy);
        }
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (draggingHandle) {
        draggingHandle = null;
        setActiveGizmo(null);
        controls.enabled = true;
        if (renderer.domElement.hasPointerCapture(ev.pointerId)) {
          renderer.domElement.releasePointerCapture(ev.pointerId);
        }
        return;
      }
      if (!rig || !onSelectRef.current) return;
      const moveDist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (moveDist > 6) return;
      setPointerNDC(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(rig.interactiveMeshes, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const groupId =
          (hitObj.userData?.atlasGroup as string) || hitObj.name.replace(/^muscle_/, '');
        const label = ATLAS_GROUP_TO_FERRO_MUSCLE[groupId] ?? groupId;
        onSelectRef.current(groupId === highlightRef.current ? null : groupId, label);
      } else if (highlightRef.current) {
        onSelectRef.current(null, null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(220, Math.round(entry.contentRect.width));
      const h = Math.max(220, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let lastTime = performance.now();
    let lastUiEmit = 0;
    let loopStarted = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const rec = recordRef.current;
      const ana = anatomyRef.current;
      const totalDur = getTotalTempoDuration(rec.overrides.tempo);

      if (playingRef.current && !draggingHandle) {
        phaseRef.current = (phaseRef.current + (dt * speedRef.current) / totalDur) % 1;
      }

      const { pose, tempoSample } = solveMotionPose3D(rec.exercise, phaseRef.current, {
        sourcePoseId: rec.sourcePoseId,
        overrides: rec.overrides,
        anatomy: ana,
      });

      if (rig) {
        updateAnatomyAtlasRig(
          rig,
          pose,
          rec.exercise,
          ana.displayMode,
          highlightRef.current,
          ana
        );
        contactShadow.position.x = pose.pelvisCenter.x;
        contactShadow.position.z = pose.pelvisCenter.z;
      }

      // Update 3D Gizmo handle positions
      gizmoGroup.visible = enableGizmosRef.current;
      if (enableGizmosRef.current) {
        gizmoHands.mesh.position.set(
          (pose.wrists.left.x + pose.wrists.right.x) * 0.5,
          (pose.wrists.left.y + pose.wrists.right.y) * 0.5,
          (pose.wrists.left.z + pose.wrists.right.z) * 0.5
        );
        gizmoPelvis.mesh.position.set(
          pose.pelvisCenter.x,
          pose.pelvisCenter.y,
          pose.pelvisCenter.z
        );
        gizmoFeet.mesh.position.set(
          (pose.ankles.left.x + pose.ankles.right.x) * 0.5,
          Math.max(0.06, (pose.ankles.left.y + pose.ankles.right.y) * 0.5),
          (pose.ankles.left.z + pose.ankles.right.z) * 0.5
        );
      }

      // Update Before/After Ghost skeleton overlay
      ghostLines.visible = showGhostRef.current;
      if (showGhostRef.current) {
        const { pose: origPose } = solveMotionPose3D(rec.exercise, phaseRef.current, {
          sourcePoseId: rec.sourcePoseId,
          overrides: DEFAULT_MOTION_OVERRIDES,
          anatomy: ana,
        });
        writeGhostSkeletonSegments(origPose, ghostPositions);
        ghostGeo.attributes.position.needsUpdate = true;
      }

      trailLineL.visible = showTrailRef.current;
      trailLineR.visible = showTrailRef.current;
      if (showTrailRef.current && trailDirtyRef.current) {
        updateTrajectoryLines();
      }

      if (camTransitionRef.current.active) {
        const lambda = 7.5;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          camTransitionRef.current.pos.x,
          lambda,
          dt
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          camTransitionRef.current.pos.y,
          lambda,
          dt
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          camTransitionRef.current.pos.z,
          lambda,
          dt
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          camTransitionRef.current.target.x,
          lambda,
          dt
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          camTransitionRef.current.target.y,
          lambda,
          dt
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          camTransitionRef.current.target.z,
          lambda,
          dt
        );
        if (
          camera.position.distanceTo(camTransitionRef.current.pos) < 0.015 &&
          controls.target.distanceTo(camTransitionRef.current.target) < 0.015
        ) {
          camTransitionRef.current.active = false;
        }
      }

      if (now - lastUiEmit > 60) {
        lastUiEmit = now;
        if (playingRef.current) {
          onTimelineRef.current?.(phaseRef.current);
        }
        onTelemetryRef.current?.({
          phase: tempoSample.phase,
          primaryJointKey: pose.telemetry.primaryJointKey,
          primaryAngleDeg: Math.round(pose.telemetry.primaryAngleDeg),
          tensionPct: Math.round(pose.telemetry.tensionFactor * 100),
          stretchPct: Math.round(pose.telemetry.stretchFactor * 100),
          totalDurationSec: tempoSample.totalDurationSec,
        });
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (disposed || loopStarted || captureMode) return;
      loopStarted = true;
      lastTime = performance.now();
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const renderDeterministicFrame = (u: number): string => {
      const rec = recordRef.current;
      const ana = anatomyRef.current;
      const { pose: camPose } = solveMotionPose3D(rec.exercise, 0, {
        sourcePoseId: rec.sourcePoseId,
        overrides: rec.overrides,
        anatomy: ana,
      });
      const cam = computeCameraForPreset(camPose, cameraPreset);
      camera.position.copy(cam.pos);
      controls.target.copy(cam.target);
      controls.update();

      const { pose } = solveMotionPose3D(rec.exercise, u, {
        sourcePoseId: rec.sourcePoseId,
        overrides: rec.overrides,
        anatomy: ana,
      });
      if (rig) {
        updateAnatomyAtlasRig(
          rig,
          pose,
          rec.exercise,
          ana.displayMode,
          highlightRef.current,
          ana
        );
        contactShadow.position.x = pose.pelvisCenter.x;
        contactShadow.position.z = pose.pelvisCenter.z;
      }
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    };

    if (captureMode) {
      window.__ferroCapture = {
        isReady: () => Boolean(rig) && !disposed,
        getDurationSec: () => {
          const rec = recordRef.current;
          const { tempoSample } = solveMotionPose3D(rec.exercise, 0, {
            sourcePoseId: rec.sourcePoseId,
            overrides: rec.overrides,
            anatomy: anatomyRef.current,
          });
          return tempoSample.totalDurationSec;
        },
        renderFrameDataUrl: (u: number) => renderDeterministicFrame(u),
      };
    }

    if (!isAnatomyAtlasReady()) setLoading(true);
    setLoadError(null);
    loadAnatomyAtlasCache()
      .then(async (cache) => {
        if (disposed) return;
        rig = createAnatomyAtlasRig(cache);
        scene.add(rig.root);
        const { pose: firstPose } = solveMotionPose3D(recordRef.current.exercise, phaseRef.current, {
          sourcePoseId: recordRef.current.sourcePoseId,
          overrides: recordRef.current.overrides,
          anatomy: anatomyRef.current,
        });
        updateAnatomyAtlasRig(
          rig,
          firstPose,
          recordRef.current.exercise,
          anatomyRef.current.displayMode,
          highlightRef.current,
          anatomyRef.current
        );
        if (!isSoftwareGl && typeof renderer.compileAsync === 'function') {
          await renderer.compileAsync(scene, camera);
        }
        if (disposed) return;
        setLoading(false);
        if (captureMode) {
          renderer.render(scene, camera);
        } else {
          frameId = window.setTimeout(startLoop, 0);
        }
      })
      .catch((err) => {
        if (disposed) return;
        console.error('Errore caricamento atlante 3D:', err);
        setLoadError('Impossibile caricare il modello anatomico 3D.');
        setLoading(false);
      });

    return () => {
      disposed = true;
      if (captureMode && window.__ferroCapture) {
        delete window.__ferroCapture;
      }
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      if (rig) {
        scene.remove(rig.root);
        rig.dispose();
      }
      trailLeftGeo.dispose();
      trailRightGeo.dispose();
      trailMatL.dispose();
      trailMatR.dispose();
      ghostGeo.dispose();
      ghostMat.dispose();
      gizmoGeo.dispose();
      ringGeo.dispose();
      gizmoHands.mat.dispose();
      gizmoPelvis.mat.dispose();
      gizmoFeet.mat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      floorTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className={`relative w-full h-full bg-[#090C12] overflow-hidden select-none ${className}`}>
      <div
        ref={mountRef}
        className={`w-full h-full touch-none ${
          activeGizmo ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* GymEngine 1:1 (480x480) Framing Safe-Zone Overlay */}
      {showFramingGuide && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10 p-5">
          <div className="relative h-full aspect-square max-w-full border border-amber-400/75">
            {/* Corner ticks */}
            <div className="absolute -top-0.5 -left-0.5 w-3.5 h-3.5 border-t-2 border-l-2 border-amber-400" />
            <div className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 border-t-2 border-r-2 border-amber-400" />
            <div className="absolute -bottom-0.5 -left-0.5 w-3.5 h-3.5 border-b-2 border-l-2 border-amber-400" />
            <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 border-b-2 border-r-2 border-amber-400" />
            {/* Subtle rule-of-thirds guides */}
            <div className="absolute inset-x-0 top-1/3 h-px bg-amber-400/15" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-amber-400/15" />
            <div className="absolute inset-y-0 left-1/3 w-px bg-amber-400/15" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-amber-400/15" />
            <div className="absolute top-2 right-2.5 font-mono-tabular text-[10px] text-amber-300 bg-[#090C12]/85 px-2 py-0.5 rounded">
              Riquadro 1:1 · 480×480 GymEngine
            </div>
          </div>
        </div>
      )}

      {/* Subtle Gizmo legend when active */}
      {enableGizmos && (
        <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-3 text-[11px] bg-[#0D1119]/92 border border-white/[0.08] px-3 py-1.5 rounded-md text-slate-300 z-10">
          <span className="text-amber-400 font-medium">Mani/Barra</span>
          <span className="text-slate-600">·</span>
          <span className="text-sky-400 font-medium">Bacino</span>
          <span className="text-slate-600">·</span>
          <span className="text-emerald-400 font-medium">Piedi</span>
          <span className="text-slate-500">— trascina in 3D</span>
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 bg-[#090C12] flex flex-col items-center justify-center gap-3 z-20">
          <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
          <div className="text-sm font-medium text-slate-300">
            Caricamento atlante anatomico 3D…
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 bg-[#090C12] flex flex-col items-center justify-center gap-2 p-6 text-center z-20">
          <div className="text-sm text-rose-400 font-medium">{loadError}</div>
        </div>
      )}

      {contextLost && !loadError && (
        <div className="absolute inset-0 bg-[#090C12] flex flex-col items-center justify-center gap-2 p-6 text-center z-20">
          <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
          <div className="text-xs text-slate-300 font-medium">Ripristino contesto WebGL…</div>
        </div>
      )}
    </div>
  );
};
