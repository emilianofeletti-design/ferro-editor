import * as THREE from 'three';
import type { ExercisePose3D, Vec3 } from '../core/exercisePoseSolver';
import { solveMotionPose3D } from '../core/motionEditorEngine';
import { auditPoseCollisions, buildBodyCapsules } from '../core/poseCollisionSolver';
import {
  DEFAULT_ANATOMY_CONFIG,
  type AnatomyConfig,
  type AuditFinding,
  type ExerciseAuditReport,
  type MotionExerciseRecord,
} from '../types/motion';

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function segSegDist(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): number {
  const u = { x: a1.x - a0.x, y: a1.y - a0.y, z: a1.z - a0.z };
  const v = { x: b1.x - b0.x, y: b1.y - b0.y, z: b1.z - b0.z };
  const w = { x: a0.x - b0.x, y: a0.y - b0.y, z: a0.z - b0.z };
  const dot = (p: Vec3, q: Vec3) => p.x * q.x + p.y * q.y + p.z * q.z;
  const a = dot(u, u);
  const b = dot(u, v);
  const c = dot(v, v);
  const d = dot(u, w);
  const e = dot(v, w);
  const D = a * c - b * b;
  let sN = 0;
  let sD = D;
  let tN = 0;
  let tD = D;
  if (D < 1e-8) {
    sN = 0;
    sD = 1;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) {
      sN = 0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }
  if (tN < 0) {
    tN = 0;
    if (-d < 0) sN = 0;
    else if (-d > a) sN = sD;
    else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) sN = 0;
    else if (-d + b > a) sN = sD;
    else {
      sN = -d + b;
      sD = a;
    }
  }
  const sc = Math.abs(sN) < 1e-8 ? 0 : sN / sD;
  const tc = Math.abs(tN) < 1e-8 ? 0 : tN / tD;
  return Math.hypot(
    w.x + sc * u.x - tc * v.x,
    w.y + sc * u.y - tc * v.y,
    w.z + sc * u.z - tc * v.z
  );
}

function getHeroCamera(pose: ExercisePose3D): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
  const t = new THREE.Vector3(pose.cameraTarget.x, pose.cameraTarget.y, pose.cameraTarget.z);
  const d = pose.cameraDist;
  const isSupine = pose.orientation === 'supine' || pose.orientation === 'prone';
  cam.position.set(
    t.x + d * (isSupine ? -0.42 : 0.62),
    t.y + (isSupine ? 0.72 : 0.32),
    d * (isSupine ? 0.84 : 0.74)
  );
  cam.lookAt(t);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/**
 * Full browser-side automated biomechanical audit covering:
 * 1. Body/equipment/floor collisions
 * 2. Limb segment integrity & hand/barbell/handle contact
 * 3. Foot-to-floor grounding & calf block clearance
 * 4. Movement continuity (joint flips & smooth kinematics)
 * 5. Camera stability & full-body/apparatus framing inside 1:1 GymEngine viewport
 * 6. Coherence between declared exercise equipment/pattern and produced pose
 */
export function runBiomechanicalAudit(
  record: MotionExerciseRecord,
  anatomy: AnatomyConfig = DEFAULT_ANATOMY_CONFIG
): ExerciseAuditReport {
  const ex = record.exercise;
  const findings: AuditFinding[] = [];
  let seq = 0;
  const pushFinding = (
    category: AuditFinding['category'],
    severity: AuditFinding['severity'],
    message: string,
    frameP?: number
  ) => {
    findings.push({
      id: `f_${++seq}`,
      category,
      severity,
      message,
      frameP,
    });
  };

  let collisionsOk = true;
  let limbContactOk = true;
  let footGroundingOk = true;
  let continuityOk = true;
  let cameraFramingOk = true;
  let coherenceOk = true;

  // Coherence check: Smith / Multipower equipment consistency on built-in definitions
  if (
    !record.parentExerciseId &&
    (ex.id.includes('_smith') || record.sourcePoseId.includes('_smith') || /multipower|smith/i.test(ex.name)) &&
    ex.equipment !== 'Multipower (Smith)'
  ) {
    coherenceOk = false;
    pushFinding(
      'coherence',
      'error',
      `Esercizio Multipower dichiarato come '${ex.equipment}' invece di 'Multipower (Smith)'.`
    );
  }

  let minFootY = 999;
  let minFootEdgeClear = 999;
  let maxBenchDrift = 0;
  let benchRef: { x: number; y: number; len: number } | null = null;
  let prevFemR: Vec3 | null = null;
  let prevTibR: Vec3 | null = null;
  let prevCamTarget: Vec3 | null = null;
  let maxCamJump = 0;
  let maxLegFlipDeg = 0;
  let minElbowDeg = 180;
  let outOfFrameCount = 0;
  let firstOutOfFrameP: number | undefined;

  const expectedThigh = 0.42 * anatomy.femurRatio * anatomy.heightScale;
  const expectedShin = 0.37 * anatomy.tibiaRatio * anatomy.heightScale;
  const expectedUpperArm = 0.30 * anatomy.humerusRatio * anatomy.heightScale;
  const expectedForearm = 0.27 * anatomy.forearmRatio * anatomy.heightScale;

  const sampleCount = 24;
  let referenceCam: THREE.PerspectiveCamera | null = null;
  const projVec = new THREE.Vector3();

  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    const { pose } = solveMotionPose3D(ex, u >= 1 ? 0 : u, {
      sourcePoseId: record.sourcePoseId,
      overrides: record.overrides,
      anatomy,
    });

    if (!referenceCam) {
      referenceCam = getHeroCamera(pose);
      // Real 3D apparatus coherence check on initial frame
      if (
        ex.equipment === 'Multipower (Smith)' &&
        record.overrides.executionMode === 'bilateral' &&
        pose.apparatus.machine?.kind !== 'smith_machine'
      ) {
        coherenceOk = false;
        pushFinding(
          'coherence',
          'error',
          `Attrezzatura Multipower dichiarata ma guida Smith Machine non presente nella scena 3D.`
        );
      }
      if (ex.equipment === 'Manubri' && pose.apparatus.barbell) {
        coherenceOk = false;
        pushFinding(
          'coherence',
          'error',
          `Attrezzatura Manubri dichiarata ma bilanciere rigido ancora presente nella scena 3D.`
        );
      }
    }

    // 1. Collisions (body vs bench / barbell / floor)
    const cols = auditPoseCollisions(pose);
    if (cols.length > 0 && collisionsOk) {
      collisionsOk = false;
      const c0 = cols[0];
      pushFinding(
        'collision',
        'error',
        `Compenetrazione rilevata (${c0.part} vs ${c0.target}, penetrazione ${c0.penCm.toFixed(1)} cm).`,
        u
      );
    }

    // Cable-vs-body clearance
    const m = pose.apparatus.machine;
    if (m?.kind === 'cable_towers' && m.towers.length > 0) {
      const caps = buildBodyCapsules(pose);
      for (const tw of m.towers) {
        const endPt = tw.attachment?.apex ?? tw.target;
        if (!endPt) continue;
        const pul = { x: tw.x, y: tw.pulleyY, z: tw.z };
        for (const c of caps) {
          if (c.name === 'fArmL' || c.name === 'fArmR' || c.name === 'uArmL' || c.name === 'uArmR')
            continue;
          if (
            (ex.id.includes('kickback') ||
              ex.id.includes('abduzione') ||
              record.sourcePoseId.includes('kickback') ||
              record.sourcePoseId.includes('abduzione')) &&
            (c.name === 'shinR' || c.name === 'footR')
          )
            continue;
          const air = segSegDist(pul, endPt, c.a, c.b) - c.r - 0.006;
          if (air < -0.03) {
            pushFinding(
              'collision',
              'warning',
              `Il cavo sfiora il distretto ${c.name} (${(air * 100).toFixed(1)} cm).`,
              u
            );
            break;
          }
        }
      }
    }

    // 2. Limb segment lengths & handle contact
    const segChecks: [string, number, number][] = [
      ['femore sx', dist3(pose.hips.left, pose.knees.left), expectedThigh],
      ['femore dx', dist3(pose.hips.right, pose.knees.right), expectedThigh],
      ['tibia sx', dist3(pose.knees.left, pose.ankles.left), expectedShin],
      ['tibia dx', dist3(pose.knees.right, pose.ankles.right), expectedShin],
      ['omero sx', dist3(pose.shoulders.left, pose.elbows.left), expectedUpperArm],
      ['omero dx', dist3(pose.shoulders.right, pose.elbows.right), expectedUpperArm],
      ['avambraccio sx', dist3(pose.elbows.left, pose.wrists.left), expectedForearm],
      ['avambraccio dx', dist3(pose.elbows.right, pose.wrists.right), expectedForearm],
    ];
    for (const [label, actual, expected] of segChecks) {
      if (Math.abs(actual - expected) > 0.025 && limbContactOk) {
        limbContactOk = false;
        pushFinding(
          'contact',
          'error',
          `Lunghezza anomala segmento ${label}: ${(actual * 100).toFixed(1)} cm (atteso ${(expected * 100).toFixed(1)} cm).`,
          u
        );
      }
    }

    // Hand-to-barbell contact check (Zercher squat cradles the barbell in the elbow-forearm crook)
    if (pose.apparatus.barbell) {
      const bc = pose.apparatus.barbell.center;
      const isZercher = record.sourcePoseId === 'ex_squat_zercher_bil';
      let barErr: number;
      if (isZercher) {
        const distPtSeg2D = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
          const dx = bx - ax;
          const dy = by - ay;
          const len2 = dx * dx + dy * dy || 1e-6;
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
          return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
        };
        const errL = distPtSeg2D(
          bc.x,
          bc.y,
          pose.elbows.left.x,
          pose.elbows.left.y,
          pose.wrists.left.x,
          pose.wrists.left.y
        );
        const errR = distPtSeg2D(
          bc.x,
          bc.y,
          pose.elbows.right.x,
          pose.elbows.right.y,
          pose.wrists.right.x,
          pose.wrists.right.y
        );
        barErr = Math.max(errL, errR);
      } else {
        const barErrL = Math.hypot(pose.wrists.left.x - bc.x, pose.wrists.left.y - bc.y);
        const barErrR = Math.hypot(pose.wrists.right.x - bc.x, pose.wrists.right.y - bc.y);
        barErr = Math.max(barErrL, barErrR);
      }
      const maxTol = isZercher ? 0.11 : 0.065;
      if (barErr > maxTol && limbContactOk) {
        limbContactOk = false;
        pushFinding(
          'contact',
          'error',
          `Distacco ${isZercher ? 'gomito' : 'mano'}-bilanciere rilevato (${(barErr * 100).toFixed(1)} cm).`,
          u
        );
      }
    }

    // 3. Foot grounding & calf block clearance
    const curMinFoot = Math.min(
      pose.footHeels.left.y,
      pose.footHeels.right.y,
      pose.footToes.left.y,
      pose.footToes.right.y
    );
    if (curMinFoot < minFootY) minFootY = curMinFoot;
    if (curMinFoot < -0.025 && footGroundingOk) {
      footGroundingOk = false;
      pushFinding(
        'grounding',
        'error',
        `Piede sotto il piano del pavimento (y=${(curMinFoot * 100).toFixed(1)} cm).`,
        u
      );
    }

    if (
      pose.apparatus.calfBlock &&
      pose.pelvisCenter.y > 0.72 &&
      record.sourcePoseId !== 'ex_squat_talloni_rialzati'
    ) {
      const b = pose.apparatus.calfBlock;
      const rearEdgeX = b.x - 0.09;
      const h = pose.footHeels.right;
      const t = pose.footToes.right;
      if (t.x > h.x + 0.05) {
        const frac = Math.max(0, Math.min(1, (rearEdgeX - h.x) / (t.x - h.x)));
        const yAtEdge = h.y + frac * (t.y - h.y);
        const clear = yAtEdge - b.y;
        if (clear < minFootEdgeClear) minFootEdgeClear = clear;
      }
    }

    // 4. Continuity: bench invariance, leg anterior flip, elbow over-fold
    if (pose.apparatus.bench) {
      const b = pose.apparatus.bench;
      const len = b.seatLength ?? 0.44;
      if (!benchRef) {
        benchRef = { x: b.seatPos.x, y: b.seatPos.y, len };
      } else {
        const drift = Math.max(
          Math.abs(b.seatPos.x - benchRef.x),
          Math.abs(b.seatPos.y - benchRef.y),
          Math.abs(len - benchRef.len)
        );
        if (drift > maxBenchDrift) maxBenchDrift = drift;
      }
    }

    const isSupine = pose.orientation === 'supine';
    const isProne = pose.orientation === 'prone';
    const tDx = pose.neckBase.x - pose.pelvisCenter.x;
    const fVx = pose.knees.right.x - pose.hips.right.x;
    const fVy = pose.knees.right.y - pose.hips.right.y;
    const fLen = Math.hypot(fVx, fVy) || 1;
    let femX = -fVy / fLen;
    let femY = fVx / fLen;
    if (isSupine || (isProne && tDx < 0)) {
      femX = -femX;
      femY = -femY;
    }
    const sVx = pose.ankles.right.x - pose.knees.right.x;
    const sVy = pose.ankles.right.y - pose.knees.right.y;
    const sLen = Math.hypot(sVx, sVy) || 1;
    let tibX = -sVy / sLen;
    let tibY = sVx / sLen;
    const ftDx = pose.footToes.right.x - pose.footHeels.right.x;
    const ftDy = pose.footToes.right.y - pose.footHeels.right.y;
    const ftLen = Math.hypot(ftDx, ftDy) || 1;
    if ((tibX * ftDx + tibY * ftDy) / ftLen < -0.1) {
      tibX = -tibX;
      tibY = -tibY;
    }
    if (prevFemR && prevTibR) {
      const fDot = Math.max(-1, Math.min(1, prevFemR.x * femX + prevFemR.y * femY));
      const tDot = Math.max(-1, Math.min(1, prevTibR.x * tibX + prevTibR.y * tibY));
      const fAng = (Math.acos(fDot) * 180) / Math.PI;
      const tAng = (Math.acos(tDot) * 180) / Math.PI;
      maxLegFlipDeg = Math.max(maxLegFlipDeg, fAng, tAng);
    }
    prevFemR = { x: femX, y: femY, z: 0 };
    prevTibR = { x: tibX, y: tibY, z: 0 };

    for (const side of ['left', 'right'] as const) {
      const sh = pose.shoulders[side];
      const el = pose.elbows[side];
      const wr = pose.wrists[side];
      const uL = dist3(sh, el) || 1;
      const fL = dist3(wr, el) || 1;
      const dotE =
        ((sh.x - el.x) * (wr.x - el.x) +
          (sh.y - el.y) * (wr.y - el.y) +
          (sh.z - el.z) * (wr.z - el.z)) /
        (uL * fL);
      const eDeg = (Math.acos(Math.max(-1, Math.min(1, dotE))) * 180) / Math.PI;
      if (eDeg < minElbowDeg) minElbowDeg = eDeg;
    }

    // 5. Camera stability & full-body framing inside 1:1 square frame
    if (prevCamTarget) {
      const jump = dist3(prevCamTarget, pose.cameraTarget);
      if (jump > maxCamJump) maxCamJump = jump;
    }
    prevCamTarget = pose.cameraTarget;

    const keyPoints: Vec3[] = [
      pose.head,
      pose.pelvisCenter,
      pose.wrists.left,
      pose.wrists.right,
      pose.footToes.left,
      pose.footToes.right,
      pose.footHeels.left,
      pose.footHeels.right,
    ];
    let frameClipped = false;
    for (const kp of keyPoints) {
      projVec.set(kp.x, kp.y, kp.z).project(referenceCam);
      if (Math.abs(projVec.x) > 0.98 || Math.abs(projVec.y) > 0.98) {
        frameClipped = true;
        break;
      }
    }
    if (frameClipped) {
      outOfFrameCount += 1;
      if (firstOutOfFrameP === undefined) firstOutOfFrameP = u;
    }
  }

  if (maxBenchDrift > 0.025) {
    continuityOk = false;
    pushFinding(
      'continuity',
      'error',
      `La panca si sposta durante la ripetizione (${(maxBenchDrift * 100).toFixed(1)} cm).`
    );
  }
  if (maxLegFlipDeg > 85) {
    continuityOk = false;
    pushFinding(
      'continuity',
      'error',
      `Inversione improvvisa dell'orientamento degli arti inferiori (${maxLegFlipDeg.toFixed(0)}°).`
    );
  }
  if (minElbowDeg < 30) {
    coherenceOk = false;
    pushFinding(
      'coherence',
      'warning',
      `Flessione gomito molto stretta (${minElbowDeg.toFixed(0)}° < 30°): verifica possibile compenetrazione avambraccio-bicipite.`
    );
  }
  if (minFootEdgeClear < 0.008) {
    footGroundingOk = false;
    pushFinding(
      'grounding',
      'error',
      `Avampiede affondato nel rialzo polpacci (${(minFootEdgeClear * 100).toFixed(1)} cm).`
    );
  }
  if (maxCamJump > 0.14) {
    cameraFramingOk = false;
    pushFinding(
      'camera',
      'warning',
      `Target telecamera instabile fra fotogrammi (${(maxCamJump * 100).toFixed(1)} cm).`
    );
  }
  if (outOfFrameCount > 3) {
    cameraFramingOk = false;
    pushFinding(
      'camera',
      'warning',
      `Alcuni segmenti toccano il bordo del frame 1:1 in ${outOfFrameCount} fotogrammi.`,
      firstOutOfFrameP
    );
  }

  const errorCount = findings.filter((f) => f.severity === 'error').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

  return {
    exerciseId: ex.id,
    ranAtIso: new Date().toISOString(),
    passed: errorCount === 0,
    errorCount,
    warningCount,
    checks: {
      collisions: collisionsOk,
      limbContact: limbContactOk,
      footGrounding: footGroundingOk,
      continuity: continuityOk,
      cameraFraming: cameraFramingOk,
      coherence: coherenceOk,
    },
    findings,
  };
}
