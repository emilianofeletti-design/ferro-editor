import * as THREE from 'three';
import type { ExercisePose3D } from './exercisePoseSolver';
import type { CameraPresetId } from '../types/motion';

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
