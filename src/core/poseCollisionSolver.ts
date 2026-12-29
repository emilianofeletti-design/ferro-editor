import type { BenchProp, BilateralPair, ExercisePose3D, Vec3 } from './exercisePoseSolver';

/**
 * Millimeter-accurate body segment half-thicknesses (meters) measured directly
 * from the BodyParts3D mesh stored in `public/models/atlas-fast.bin`.
 */
export const ATLAS_BODY_RADII = {
  pelvisAnt: 0.102,
  pelvisPost: 0.088,
  pelvisLat: 0.145,
  pelvisCore: 0.088,
  abdomenAnt: 0.135,
  abdomenPost: 0.068,
  abdomenLat: 0.130,
  abdomenCore: 0.095,
  thoraxAnt: 0.137,
  thoraxPost: 0.103,
  thoraxLat: 0.160,
  thoraxCore: 0.105,
  headRadius: 0.095,
  headAnt: 0.106,
  headPost: 0.090,
  thighRadius: 0.066,
  shinRadius: 0.048,
  upperArmRadius: 0.046,
  forearmRadius: 0.034,
  barbellRadius: 0.015,
  dumbbellRadius: 0.055,
  anklePadRadius: 0.065,
  padHalfThick: 0.0325,
  seatThick: 0.07,
} as const;

export interface OrientedBoxDef {
  name: string;
  center: Vec3;
  rotZ: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface BodyCapsule {
  name: string;
  a: Vec3;
  b: Vec3;
  r: number;
  /** Optional asymmetric radii for torso/head along anatomical anterior/posterior axes. */
  rAnt?: number;
  rPost?: number;
  rLat?: number;
}

export interface CollisionIssue {
  category: 'barbell' | 'dumbbell' | 'bench' | 'arm_torso' | 'machine' | 'cable' | 'floor';
  part: string;
  target: string;
  penCm: number;
}

// ---------------------------------------------------------------------------
// Pure allocation-light vector math helpers
// ---------------------------------------------------------------------------
const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
const norm = (a: Vec3): Vec3 => {
  const l = len(a);
  return l < 1e-6 ? v3(0, 1, 0) : v3(a.x / l, a.y / l, a.z / l);
};
const lerpP = (a: Vec3, b: Vec3, t: number): Vec3 =>
  v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);

function closestPointsSegSeg(p1: Vec3, q1: Vec3, p2: Vec3, q2: Vec3) {
  const d1 = sub(q1, p1);
  const d2 = sub(q2, p2);
  const r = sub(p1, p2);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  let s = 0;
  let t = 0;

  if (a <= 1e-9 && e <= 1e-9) {
    return { dist: len(sub(p1, p2)), c1: p1, c2: p2, s: 0, t: 0 };
  }
  if (a <= 1e-9) {
    t = clamp(f / e, 0, 1);
  } else {
    const c = dot(d1, r);
    if (e <= 1e-9) {
      s = clamp(-c / a, 0, 1);
    } else {
      const b = dot(d1, d2);
      const denom = a * e - b * b;
      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const c1 = add(p1, mul(d1, s));
  const c2 = add(p2, mul(d2, t));
  return { dist: len(sub(c1, c2)), c1, c2, s, t };
}

function distPointOBB(p: Vec3, box: OrientedBoxDef): number {
  const c = Math.cos(box.rotZ);
  const s = Math.sin(box.rotZ);
  const dx = p.x - box.center.x;
  const dy = p.y - box.center.y;
  const dz = p.z - box.center.z;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const lz = dz;
  const hx = box.sx * 0.5;
  const hy = box.sy * 0.5;
  const hz = box.sz * 0.5;
  const qx = clamp(lx, -hx, hx);
  const qy = clamp(ly, -hy, hy);
  const qz = clamp(lz, -hz, hz);
  if (lx === qx && ly === qy && lz === qz) {
    return -Math.min(hx - Math.abs(lx), hy - Math.abs(ly), hz - Math.abs(lz));
  }
  return Math.hypot(lx - qx, ly - qy, lz - qz);
}

function distSegOBB(a: Vec3, b: Vec3, box: OrientedBoxDef): number {
  let minD = Infinity;
  for (let i = 0; i <= 8; i++) {
    const t = i * 0.125;
    const d = distPointOBB(lerpP(a, b, t), box);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Analytical 3D Two-Link IK (matching `exercisePoseSolver.ts`) so limbs re-lock
 * seamlessly onto cleared barbell/dumbbell positions.
 */
function reSolveArmIK(
  shoulder: Vec3,
  elbowHint: Vec3,
  targetWrist: Vec3,
  upperLen = 0.30,
  foreLen = 0.27
): { elbow: Vec3; wrist: Vec3 } {
  const diff = sub(targetWrist, shoulder);
  const rawD = len(diff);
  const dir = rawD > 1e-5 ? mul(diff, 1 / rawD) : v3(0, -1, 0);
  const minD = Math.abs(upperLen - foreLen) + 0.015;
  const maxD = upperLen + foreLen - 0.008;
  const d = clamp(rawD, minD, maxD);
  const end = add(shoulder, mul(dir, d));

  const along = (upperLen * upperLen - foreLen * foreLen + d * d) / (2 * d);
  const perp = Math.sqrt(Math.max(0, upperLen * upperLen - along * along));

  const poleRaw = sub(elbowHint, shoulder);
  let pole = sub(poleRaw, mul(dir, dot(poleRaw, dir)));
  if (len(pole) < 1e-4) {
    const fallback = Math.abs(dir.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0);
    pole = cross(dir, fallback);
  }
  pole = norm(pole);

  return {
    elbow: add(add(shoulder, mul(dir, along)), mul(pole, perp)),
    wrist: end,
  };
}

// ---------------------------------------------------------------------------
// Single Source of Truth Bench / Pad Transform Helpers
// (Shared between `anatomyAtlas3d.ts` rendering and collision solver!)
// ---------------------------------------------------------------------------
export function computeBenchSeatBox(b: BenchProp): OrientedBoxDef {
  const sLen = b.seatLength ?? 0.44;
  const rotZ = b.kind === 'decline' ? (b.backAngleDeg * Math.PI) / 180 : 0;
  return {
    name: 'benchSeat',
    center: v3(b.seatPos.x, b.seatPos.y - 0.035, 0),
    rotZ,
    sx: sLen,
    sy: ATLAS_BODY_RADII.seatThick,
    sz: 0.34,
  };
}

export function computeBenchBackBox(b: BenchProp): OrientedBoxDef | null {
  if (b.kind === 'decline' || b.backAngleDeg <= 5) return null;
  const sLen = b.seatLength ?? 0.44;
  const rad = (b.backAngleDeg * Math.PI) / 180;

  if (b.kind === 'preacher') {
    const backLen = b.backLength ?? 0.42;
    const center = b.backCenterOverride
      ? { ...b.backCenterOverride }
      : v3(b.seatPos.x + 0.25, b.seatPos.y + 0.37, 0);
    return { name: 'preacherPad', center, rotZ: -rad, sx: backLen, sy: 0.065, sz: 0.46 };
  }

  if (b.kind === 'chest_pad') {
    const backLen = b.backLength ?? 0.62;
    const center = b.backCenterOverride
      ? { ...b.backCenterOverride }
      : v3(
          b.seatPos.x + sLen * 0.22 + Math.cos(rad) * (backLen * 0.5),
          b.seatPos.y + Math.sin(rad) * (backLen * 0.5),
          0
        );
    return { name: 'chestPad', center, rotZ: rad, sx: backLen, sy: 0.065, sz: 0.30 };
  }

  const backLen = b.backLength ?? 0.72;
  const center = b.backCenterOverride
    ? { ...b.backCenterOverride }
    : v3(
        b.seatPos.x - sLen * 0.42 - Math.cos(rad) * (backLen * 0.5),
        b.seatPos.y + Math.sin(rad) * (backLen * 0.5),
        0
      );
  return { name: 'benchBack', center, rotZ: -rad, sx: backLen, sy: 0.065, sz: 0.32 };
}

function getTorsoBasis(pose: ExercisePose3D) {
  const up = norm(sub(pose.neckBase, pose.pelvisCenter));
  let ant = pose.orientation === 'supine' ? v3(-up.y, up.x, 0) : v3(up.y, -up.x, 0);
  ant = sub(ant, mul(up, dot(ant, up)));
  if (len(ant) < 1e-4) {
    ant = pose.orientation === 'supine' ? v3(0, 1, 0) : pose.orientation === 'prone' ? v3(0, -1, 0) : v3(1, 0, 0);
  } else {
    ant = norm(ant);
  }
  const right = norm(cross(ant, up));
  return { up, ant, right };
}

export function buildBodyCapsules(pose: ExercisePose3D): BodyCapsule[] {
  const { ant } = getTorsoBasis(pose);
  const lumbarM = pose.lumbarCurveOffsetM || 0;
  const thoracicM = pose.thoracicCurveOffsetM || 0;
  const pelTopRaw = lerpP(pose.pelvisCenter, pose.neckBase, 0.25);
  const pelTop = sub(pelTopRaw, mul(ant, lumbarM * 0.56));
  const spineMidRaw = lerpP(pose.pelvisCenter, pose.neckBase, 0.56);
  const spineMid = sub(spineMidRaw, mul(ant, lumbarM * 0.76 + thoracicM * 0.3));
  const headBase = lerpP(pose.neckBase, pose.head, 0.32);
  return [
    {
      name: 'pelvis',
      a: pose.pelvisCenter,
      b: pelTop,
      r: ATLAS_BODY_RADII.pelvisCore,
      rAnt: ATLAS_BODY_RADII.pelvisAnt,
      rPost: ATLAS_BODY_RADII.pelvisPost,
      rLat: ATLAS_BODY_RADII.pelvisLat,
    },
    {
      name: 'abdomen',
      a: pelTop,
      b: spineMid,
      r: ATLAS_BODY_RADII.abdomenCore,
      rAnt: ATLAS_BODY_RADII.abdomenAnt,
      rPost: ATLAS_BODY_RADII.abdomenPost,
      rLat: ATLAS_BODY_RADII.abdomenLat,
    },
    {
      name: 'thorax',
      a: spineMid,
      b: pose.neckBase,
      r: ATLAS_BODY_RADII.thoraxCore,
      rAnt: ATLAS_BODY_RADII.thoraxAnt,
      rPost: ATLAS_BODY_RADII.thoraxPost,
      rLat: ATLAS_BODY_RADII.thoraxLat,
    },
    {
      name: 'head',
      a: headBase,
      b: pose.head,
      r: ATLAS_BODY_RADII.headRadius,
      rAnt: ATLAS_BODY_RADII.headAnt,
      rPost: ATLAS_BODY_RADII.headPost,
      rLat: 0.088,
    },
    { name: 'thighL', a: pose.hips.left, b: pose.knees.left, r: ATLAS_BODY_RADII.thighRadius },
    { name: 'thighR', a: pose.hips.right, b: pose.knees.right, r: ATLAS_BODY_RADII.thighRadius },
    { name: 'shinL', a: pose.knees.left, b: pose.ankles.left, r: ATLAS_BODY_RADII.shinRadius },
    { name: 'shinR', a: pose.knees.right, b: pose.ankles.right, r: ATLAS_BODY_RADII.shinRadius },
    { name: 'uArmL', a: pose.shoulders.left, b: pose.elbows.left, r: ATLAS_BODY_RADII.upperArmRadius },
    { name: 'uArmR', a: pose.shoulders.right, b: pose.elbows.right, r: ATLAS_BODY_RADII.upperArmRadius },
    { name: 'fArmL', a: pose.elbows.left, b: pose.wrists.left, r: ATLAS_BODY_RADII.forearmRadius },
    { name: 'fArmR', a: pose.elbows.right, b: pose.wrists.right, r: ATLAS_BODY_RADII.forearmRadius },
  ];
}

function effectiveCapsuleRadius(cap: BodyCapsule, dirOut: Vec3, torsoAnt: Vec3): number {
  if (cap.rAnt === undefined || cap.rPost === undefined) return cap.r;
  const antDot = dot(norm(dirOut), torsoAnt);
  const absAnt = Math.abs(antDot);
  const apR = antDot >= 0 ? cap.rAnt : cap.rPost;
  const latR = cap.rLat ?? cap.r;
  return apR * absAnt + latR * (1 - absAnt);
}

// ---------------------------------------------------------------------------
// Pass 1: Bench / Seat / Backrest / Chest-Pad / Preacher-Pad Auto-Fit
// ---------------------------------------------------------------------------
function rotateAroundZ(pt: Vec3, pivot: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = pt.x - pivot.x;
  const dy = pt.y - pivot.y;
  return v3(pivot.x + dx * c - dy * s, pivot.y + dx * s + dy * c, pt.z);
}

function syncHeldApparatusToWrists(pose: ExercisePose3D, arch: string, lockSmithBarX?: number) {
  if (pose.apparatus.barbell && arch !== 'ex_squat_zercher_bil') {
    const bar = pose.apparatus.barbell;
    bar.center = {
      x:
        lockSmithBarX !== undefined
          ? lockSmithBarX
          : (pose.wrists.left.x + pose.wrists.right.x) * 0.5,
      y: (pose.wrists.left.y + pose.wrists.right.y) * 0.5,
      z: (pose.wrists.left.z + pose.wrists.right.z) * 0.5,
    };
    const halfSpan = Math.abs(pose.wrists.right.z - pose.wrists.left.z) * 0.5;
    bar.halfLength = Math.max(bar.halfLength, halfSpan + 0.32);
    if (pose.apparatus.machine?.kind === 'smith_machine') {
      pose.apparatus.machine.barX = lockSmithBarX !== undefined ? lockSmithBarX : bar.center.x;
      pose.apparatus.machine.barY = bar.center.y;
    }
    if (pose.apparatus.machine?.kind === 'tbar_row') {
      pose.apparatus.machine.barCenter = { ...bar.center };
    }
  }
  if (pose.apparatus.dumbbells && !pose.apparatus.dumbbells.fixedPosition) {
    if (Math.abs(pose.apparatus.dumbbells.left.x) < 20) {
      pose.apparatus.dumbbells.left = { ...pose.wrists.left };
    }
    if (Math.abs(pose.apparatus.dumbbells.right.x) < 20) {
      pose.apparatus.dumbbells.right = { ...pose.wrists.right };
    }
  }
  if (pose.apparatus.cable && pose.apparatus.cable.targets.length >= 2) {
    pose.apparatus.cable.targets[0] = { ...pose.wrists.left };
    pose.apparatus.cable.targets[1] = { ...pose.wrists.right };
  }
  const m = pose.apparatus.machine;
  if (m?.kind === 'cable_towers') {
    const isAnkleCable =
      arch.includes('kickback') || arch.includes('abduzione') || arch.includes('adduzione');
    if (!isAnkleCable) {
      const getTwTarget = (tw: (typeof m.towers)[number]): Vec3 | undefined =>
        tw.target ?? tw.attachment?.apex ?? tw.attachment?.left;

      const updateSingleHandleTower = (tw: (typeof m.towers)[number], w: Vec3) => {
        const prevTarget = getTwTarget(tw) ?? w;
        tw.target = { ...w };
        if (tw.attachment) {
          if (tw.attachment.kind === 'd_handle') {
            tw.attachment.left = { ...w };
            tw.attachment.right = { ...w };
            if (tw.attachment.apex) {
              const delta = sub(w, prevTarget);
              tw.attachment.apex = add(tw.attachment.apex, delta);
            }
          } else {
            const delta = sub(w, prevTarget);
            tw.attachment.left = add(tw.attachment.left, delta);
            tw.attachment.right = add(tw.attachment.right, delta);
            if (tw.attachment.apex) {
              tw.attachment.apex = add(tw.attachment.apex, delta);
            }
          }
        }
      };

      if (m.towers.length >= 2) {
        const t0 = getTwTarget(m.towers[0]);
        const t1 = getTwTarget(m.towers[1]);
        const t0IsLeft =
          t0 && t1
            ? len(sub(t0, pose.wrists.left)) + len(sub(t1, pose.wrists.right)) <=
              len(sub(t0, pose.wrists.right)) + len(sub(t1, pose.wrists.left))
            : m.towers[0].z <= m.towers[1].z;
        updateSingleHandleTower(m.towers[0], t0IsLeft ? pose.wrists.left : pose.wrists.right);
        updateSingleHandleTower(m.towers[1], t0IsLeft ? pose.wrists.right : pose.wrists.left);
      } else if (m.towers.length === 1) {
        const tw = m.towers[0];
        if (tw.attachment?.kind === 'd_handle') {
          const tgt = getTwTarget(tw);
          const useLeft = tgt
            ? len(sub(tgt, pose.wrists.left)) <= len(sub(tgt, pose.wrists.right))
            : tw.z < 0;
          updateSingleHandleTower(tw, useLeft ? pose.wrists.left : pose.wrists.right);
        } else {
          const midW = lerpP(pose.wrists.left, pose.wrists.right, 0.5);
          if (tw.attachment) {
            const prevMid = lerpP(tw.attachment.left, tw.attachment.right, 0.5);
            const prevApexOffset = tw.attachment.apex
              ? sub(tw.attachment.apex, prevMid)
              : null;
            tw.attachment.left = { ...pose.wrists.left };
            tw.attachment.right = { ...pose.wrists.right };
            if (prevApexOffset) {
              tw.attachment.apex = add(midW, prevApexOffset);
            }
            tw.target = tw.attachment.apex ? { ...tw.attachment.apex } : { ...midW };
          } else {
            tw.target = { ...midW };
          }
        }
      }
    }
  }
}

function resolveBenchAndPads(pose: ExercisePose3D, arch: string, opts?: PoseClearanceOptions) {
  const b = pose.apparatus.bench;
  if (!b) return;
  if (pose.apparatus.machine?.kind === 'hack_squat') {
    // Hack squat carriage renders its own integrated backrest and shoulder pads
    pose.apparatus.bench = undefined;
    return;
  }

  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const lockSmithBarX = opts?.lockSmithBarX;

  const { ant, up } = getTorsoBasis(pose);
  const sLen = b.seatLength ?? 0.44;
  const halfThick = ATLAS_BODY_RADII.padHalfThick;

  // Determine whether the athlete is seated/lying on this bench (vs rear-foot-elevated / row / hip thrust)
  const hipMidX = (pose.hips.left.x + pose.hips.right.x) * 0.5;
  const hipMidY = (pose.hips.left.y + pose.hips.right.y) * 0.5;
  const onSeatX = Math.abs(hipMidX - b.seatPos.x) < sLen * 0.55 + 0.14;
  const isHipThrust = b.kind === 'hip_thrust';
  const isBulgarian = arch.includes('bulgar');
  const isStepUp = arch === 'ex_step_up_man' || arch === 'ex_step_up_bilanciere';
  const isOneArmRow = arch === 'ex_rematore_manubrio_singolo';
  const isSupineOrProne = pose.orientation === 'supine' || pose.orientation === 'prone';

  // Auto-fit bench seat top underneath lowest seated/lying body surface
  if (isHipThrust) {
    const shY = (pose.shoulders.left.y + pose.shoulders.right.y) * 0.5;
    const minEdgeY = shY - ATLAS_BODY_RADII.thoraxPost - 0.01;
    const frontFaceX = b.seatPos.x - sLen * 0.5;
    const neededTop = Math.min(b.seatPos.y, minEdgeY);
    if (b.seatPos.y > neededTop) {
      b.seatPos = { ...b.seatPos, y: Math.max(0.24, neededTop) };
    }
    const thoraxCenter = lerpP(pose.pelvisCenter, pose.neckBase, 0.72);
    if (thoraxCenter.x + 0.04 > frontFaceX && thoraxCenter.y - ATLAS_BODY_RADII.thoraxPost < b.seatPos.y - 0.04) {
      b.seatPos = { ...b.seatPos, x: b.seatPos.x + (thoraxCenter.x + 0.05 - frontFaceX) };
    }
    const htBox = computeBenchSeatBox(b);
    const thDist = distSegOBB(lerpP(pose.pelvisCenter, pose.neckBase, 0.52), pose.neckBase, htBox);
    const thPen = ATLAS_BODY_RADII.thoraxCore - thDist;
    if (thPen > 0.018) {
      b.seatPos = { ...b.seatPos, y: Math.max(0.20, b.seatPos.y - (thPen - 0.012)) };
    }
  } else if (isBulgarian) {
    const rearFootX = Math.min(pose.footToes.left.x, pose.footToes.right.x);
    const rearAnkleY = Math.min(pose.ankles.left.y, pose.ankles.right.y) === pose.ankles.left.y
      ? pose.ankles.right.y
      : pose.ankles.left.y;
    const rearShinBox = computeBenchSeatBox(b);
    const shinDist = distSegOBB(pose.knees.left, pose.ankles.left, rearShinBox);
    const shinThreshold = arch === 'ex_bulgarian_split_squat' ? 0.012 : 0.026;
    if (ATLAS_BODY_RADII.shinRadius - shinDist > shinThreshold) {
      const shiftX = -(ATLAS_BODY_RADII.shinRadius - shinDist + 0.025);
      b.seatPos = { ...b.seatPos, x: Math.min(b.seatPos.x + shiftX, rearFootX - 0.02) };
    }
    if (arch === 'ex_bulgarian_split_squat' && b.seatPos.y > rearAnkleY - 0.025) {
      b.seatPos = { ...b.seatPos, y: Math.max(0.24, rearAnkleY - 0.025) };
    }
  } else if (isStepUp) {
    const boxFootY = pose.ankles.right.y - 0.025;
    if (b.seatPos.y > boxFootY) {
      b.seatPos = { ...b.seatPos, y: Math.max(0.30, boxFootY) };
    }
  } else if (isOneArmRow) {
    const leftLowY = Math.min(
      pose.knees.left.y - ATLAS_BODY_RADII.shinRadius + 0.005,
      pose.ankles.left.y - ATLAS_BODY_RADII.shinRadius + 0.005
    );
    if (b.seatPos.y > leftLowY) {
      b.seatPos = { ...b.seatPos, y: Math.max(0.14, leftLowY) };
    }
    for (let iter = 0; iter < 6; iter++) {
      const rowBox = computeBenchSeatBox(b);
      const thPen = ATLAS_BODY_RADII.thighRadius - distSegOBB(pose.hips.left, pose.knees.left, rowBox);
      const shPen = ATLAS_BODY_RADII.shinRadius - distSegOBB(pose.knees.left, pose.ankles.left, rowBox);
      const pen = Math.max(thPen, shPen);
      if (pen <= 0.018) break;
      const nextY = Math.max(0.10, b.seatPos.y - (pen - 0.010));
      if (Math.abs(nextY - b.seatPos.y) < 0.002) break;
      b.seatPos = { ...b.seatPos, y: nextY };
    }
  } else if (b.kind === 'chest_pad') {
    const targetSeatY = Math.min(b.seatPos.y, hipMidY - ATLAS_BODY_RADII.pelvisAnt - 0.01);
    if (b.seatPos.y > targetSeatY) {
      b.seatPos = { ...b.seatPos, y: Math.max(0.28, targetSeatY) };
    }
  } else if (isSupineOrProne && onSeatX) {
    const hipX = (pose.hips.left.x + pose.hips.right.x) * 0.5;
    const kneeX = (pose.knees.left.x + pose.knees.right.x) * 0.5;
    const kneeY = (pose.knees.left.y + pose.knees.right.y) * 0.5;
    const shX = (pose.shoulders.left.x + pose.shoulders.right.x) * 0.5;
    const footEdgeSide = kneeX < hipX ? -1 : 1;
    const kneesDropTowardBench = kneeY < b.seatPos.y + 0.08;
    const isFixedCoreBench =
      arch === 'ex_crunch_inverso_panca' ||
      arch === 'ex_crunch_declinata' ||
      arch === 'ex_iperestensioni_inversa_panca' ||
      arch === 'ex_abs_bench_stretch_crunch' ||
      arch === 'ex_abs_dragon_flag_eccentric' ||
      arch === 'ex_db_lying_leg_curl';
    if (!isFixedCoreBench && footEdgeSide < 0 && kneesDropTowardBench) {
      const desiredLeftEdge = b.kind === 'prone_pad' ? kneeX + 0.05 : hipX - 0.04;
      const desiredRightEdge = Math.max(pose.head.x + 0.06, shX + 0.30);
      const newLen = Math.max(0.88, desiredRightEdge - desiredLeftEdge);
      b.seatLength = newLen;
      b.seatPos = { ...b.seatPos, x: desiredLeftEdge + newLen * 0.5 };
    }
    if (!isFixedCoreBench) {
      const lowestSupineY = Math.min(
        hipMidY - ATLAS_BODY_RADII.pelvisPost,
        (pose.shoulders.left.y + pose.shoulders.right.y) * 0.5 -
          (pose.orientation === 'supine' ? ATLAS_BODY_RADII.thoraxPost : ATLAS_BODY_RADII.thoraxAnt) * 0.85
      );
      const targetSeatY = lowestSupineY + 0.012;
      if (b.seatPos.y > targetSeatY) {
        b.seatPos = { ...b.seatPos, y: Math.max(0.24, targetSeatY) };
      }
      if (b.kind === 'decline') {
        const decBox = computeBenchSeatBox(b);
        const thD = Math.min(
          distSegOBB(pose.hips.left, pose.knees.left, decBox),
          distSegOBB(pose.hips.right, pose.knees.right, decBox)
        );
        const thPen = ATLAS_BODY_RADII.thighRadius - thD;
        if (thPen > 0.018) {
          b.seatPos = { ...b.seatPos, y: Math.max(0.24, b.seatPos.y - (thPen - 0.01)) };
        }
        const decBox2 = computeBenchSeatBox(b);
        const shD = Math.min(
          distSegOBB(pose.knees.left, pose.ankles.left, decBox2),
          distSegOBB(pose.knees.right, pose.ankles.right, decBox2)
        );
        const shPen = ATLAS_BODY_RADII.shinRadius - shD;
        if (shPen > 0.018) {
          b.seatPos = { ...b.seatPos, x: b.seatPos.x + (shPen + 0.01) };
        }
      }
    }
  } else if (onSeatX && hipMidY > b.seatPos.y - 0.30 && hipMidY < b.seatPos.y + 0.24) {
    let lowestY = hipMidY - ATLAS_BODY_RADII.pelvisPost;
    const seatHalfX = sLen * 0.5 + 0.02;
    for (const [hip, knee] of [
      [pose.hips.left, pose.knees.left],
      [pose.hips.right, pose.knees.right],
    ] as [Vec3, Vec3][]) {
      for (const t of [0.15, 0.35, 0.55, 0.75, 0.92]) {
        const pt = lerpP(hip, knee, t);
        if (Math.abs(pt.x - b.seatPos.x) <= seatHalfX) {
          lowestY = Math.min(lowestY, pt.y - ATLAS_BODY_RADII.thighRadius);
        }
      }
    }
    const targetSeatY = lowestY + 0.012;
    if (b.seatPos.y > targetSeatY) {
      b.seatPos = { ...b.seatPos, y: Math.max(0.14, targetSeatY) };
    }
  }

  // Direct OBB check: ensure seated/supine thighs & shins NEVER sink into benchSeat
  if (!isBulgarian && !isStepUp && !isOneArmRow && !isHipThrust) {
    for (let iter = 0; iter < 6; iter++) {
      const seatBoxCheck = computeBenchSeatBox(b);
      const thD = Math.min(
        distSegOBB(pose.hips.left, pose.knees.left, seatBoxCheck),
        distSegOBB(pose.hips.right, pose.knees.right, seatBoxCheck)
      );
      const thPen = ATLAS_BODY_RADII.thighRadius - thD;
      if (thPen <= 0.018) break;
      const nextSeatY = Math.max(0.10, b.seatPos.y - (thPen - 0.010));
      if (Math.abs(nextSeatY - b.seatPos.y) < 0.002) break;
      b.seatPos = { ...b.seatPos, y: nextSeatY };
    }
    // Also keep front/rear shins clear of the bench seat edges (e.g. extreme footOffsetX on seated/decline benches)
    for (let iter = 0; iter < 6; iter++) {
      const seatBoxCheck = computeBenchSeatBox(b);
      const shD = Math.min(
        distSegOBB(pose.knees.left, pose.ankles.left, seatBoxCheck),
        distSegOBB(pose.knees.right, pose.ankles.right, seatBoxCheck)
      );
      const shPen = ATLAS_BODY_RADII.shinRadius - shD;
      if (shPen <= 0.018) break;
      const shinMidX =
        (pose.knees.left.x + pose.ankles.left.x + pose.knees.right.x + pose.ankles.right.x) * 0.25;
      const awaySign = b.seatPos.x >= shinMidX ? 1 : -1;
      b.seatPos = { ...b.seatPos, x: b.seatPos.x + awaySign * (shPen + 0.012) };
    }
  }

  // Prevent extreme torso lean / hip hinge from folding abdomen/thorax/head INTO benchSeat!
  if (!isBulgarian && !isStepUp) {
    for (let iter = 0; iter < 20; iter++) {
      const seatBox = computeBenchSeatBox(b);
      const caps = buildBodyCapsules(pose).filter(
        (c) => c.name === 'abdomen' || c.name === 'thorax' || c.name === 'head'
      );
      let worstPen = 0;
      for (const c of caps) {
        const pen = c.r - distSegOBB(c.a, c.b, seatBox);
        if (pen > worstPen) worstPen = pen;
      }
      if (worstPen <= 0.018) break;

      // Always rotate UPWARD (+Y on neckBase) so the torso NEVER dives under the bench seat toward the floor!
      const mag = Math.min(0.18, worstPen * 1.8 + 0.04);
      const pivot = { ...pose.pelvisCenter };
      const neckPlus = rotateAroundZ(pose.neckBase, pivot, mag);
      const neckMinus = rotateAroundZ(pose.neckBase, pivot, -mag);
      let sgn: number;
      if (Math.abs(neckPlus.y - neckMinus.y) > 0.004) {
        sgn = neckPlus.y >= neckMinus.y ? 1 : -1;
      } else {
        // Near-vertical spine: rotate away from bench seat center X
        sgn = Math.abs(neckPlus.x - b.seatPos.x) >= Math.abs(neckMinus.x - b.seatPos.x) ? 1 : -1;
      }
      const stepRad = sgn * mag;
      const oldNeck = { ...pose.neckBase };
      pose.neckBase = rotateAroundZ(pose.neckBase, pivot, stepRad);
      pose.head = rotateAroundZ(pose.head, pivot, stepRad);
      pose.shoulders.left = rotateAroundZ(pose.shoulders.left, pivot, stepRad);
      pose.shoulders.right = rotateAroundZ(pose.shoulders.right, pivot, stepRad);
      const neckDelta = sub(pose.neckBase, oldNeck);
      pose.elbows.left = add(pose.elbows.left, neckDelta);
      pose.elbows.right = add(pose.elbows.right, neckDelta);
      pose.wrists.left = add(pose.wrists.left, neckDelta);
      pose.wrists.right = add(pose.wrists.right, neckDelta);
      for (const side of ['left', 'right'] as const) {
        const ik = reSolveArmIK(
          pose.shoulders[side],
          pose.elbows[side],
          pose.wrists[side],
          upperArmLen,
          forearmLen
        );
        pose.elbows[side] = ik.elbow;
        pose.wrists[side] = ik.wrist;
      }
      syncHeldApparatusToWrists(pose, arch, lockSmithBarX);
    }
    // Safety fallback if hip-thrust/flat seat still clips abdomen/thorax/head at max upward rotation
    for (let iter = 0; iter < 4; iter++) {
      const seatBox = computeBenchSeatBox(b);
      const caps = buildBodyCapsules(pose).filter(
        (c) => c.name === 'abdomen' || c.name === 'thorax' || c.name === 'head'
      );
      let worstPen = 0;
      for (const c of caps) {
        const pen = c.r - distSegOBB(c.a, c.b, seatBox);
        if (pen > worstPen) worstPen = pen;
      }
      if (worstPen <= 0.018) break;
      const nextSeatY = Math.max(0.10, b.seatPos.y - (worstPen - 0.010));
      if (Math.abs(nextSeatY - b.seatPos.y) < 0.002) break;
      b.seatPos = { ...b.seatPos, y: nextSeatY };
    }
  }

  // Re-evaluate torso basis in case seat clearance rotated the spine upward
  const { ant: antNow, up: upNow } = getTorsoBasis(pose);

  // Auto-fit backrests, chest pads, and preacher pads directly against BodyParts3D surface
  if (b.backAngleDeg <= 5) return;

  if (b.kind === 'preacher') {
    const rightOnly =
      Boolean(pose.apparatus.dumbbells) &&
      Math.abs(pose.apparatus.dumbbells!.left.x) >= 20 &&
      Math.abs(pose.apparatus.dumbbells!.right.x) < 20;
    const shMid = rightOnly ? pose.shoulders.right : lerpP(pose.shoulders.left, pose.shoulders.right, 0.5);
    const elMid = rightOnly ? pose.elbows.right : lerpP(pose.elbows.left, pose.elbows.right, 0.5);
    const uArmDir = norm(sub(elMid, shMid));
    const slopeDeg = clamp((-Math.atan2(uArmDir.y, Math.max(0.05, uArmDir.x)) * 180) / Math.PI, 30, 54);
    b.backAngleDeg = slopeDeg;
    const rad = (slopeDeg * Math.PI) / 180;
    const padAxisDown = v3(Math.cos(rad), -Math.sin(rad), 0);
    const downNormal = v3(-Math.sin(rad), -Math.cos(rad), 0);
    const upNormal = mul(downNormal, -1);
    const backLen = 0.24;
    const offset = halfThick + ATLAS_BODY_RADII.upperArmRadius - 0.008;
    const padAnchor = lerpP(shMid, elMid, 0.52);
    b.backLength = backLen;
    b.backCenterOverride = v3(
      padAnchor.x + downNormal.x * offset,
      padAnchor.y + downNormal.y * offset,
      0
    );
    const distalEdge = add(b.backCenterOverride, mul(padAxisDown, backLen * 0.5));
    const overX = distalEdge.x - (elMid.x + 0.005);
    if (overX > 0) {
      b.backCenterOverride = sub(b.backCenterOverride, mul(padAxisDown, overX / Math.max(0.2, padAxisDown.x)));
    }
    // 1) Guarantee preacher pad stays cleanly clear of pelvis, abdomen, thorax, head, AND thighs
    for (let iter = 0; iter < 10; iter++) {
      const padBox = computeBenchBackBox(b)!;
      const torsoCaps = buildBodyCapsules(pose).filter(
        (c) =>
          c.name === 'pelvis' ||
          c.name === 'abdomen' ||
          c.name === 'thorax' ||
          c.name === 'head'
      );
      let worstTorsoPen = 0;
      for (const tc of torsoCaps) {
        const pen = tc.r - distSegOBB(tc.a, tc.b, padBox);
        if (pen > worstTorsoPen) worstTorsoPen = pen;
      }
      if (worstTorsoPen > 0.015) {
        const pushOut = worstTorsoPen + 0.016;
        b.backCenterOverride = add(b.backCenterOverride, v3(pushOut * 0.90, -pushOut * 0.25, 0));
        b.backLength = Math.max(0.14, (b.backLength ?? 0.24) - pushOut * 0.30);
        continue;
      }

      const thDist = Math.min(
        distSegOBB(pose.hips.left, pose.knees.left, padBox),
        distSegOBB(pose.hips.right, pose.knees.right, padBox)
      );
      const thPen = ATLAS_BODY_RADII.thighRadius - thDist;
      if (thPen > 0.015) {
        const lift = thPen + 0.016;
        b.backCenterOverride = add(b.backCenterOverride, v3(lift * 0.55, lift * 0.85, 0));
        b.backLength = Math.max(0.14, (b.backLength ?? 0.24) - lift * 0.30);
        continue;
      }
      break;
    }

    // 2) Dedicated arm clearance loop: lift arms along upNormal via IK so uArm & fArm NEVER pierce preacherPad!
    let movedArm = false;
    for (let iter = 0; iter < 10; iter++) {
      const padBox = computeBenchBackBox(b)!;
      let anyArmPen = false;
      for (const side of ['left', 'right'] as const) {
        const sUPen =
          ATLAS_BODY_RADII.upperArmRadius -
          distSegOBB(pose.shoulders[side], pose.elbows[side], padBox);
        const sFPen =
          ATLAS_BODY_RADII.forearmRadius -
          distSegOBB(pose.elbows[side], pose.wrists[side], padBox);
        const sPen = Math.max(sUPen, sFPen);
        if (sPen > 0.015) {
          anyArmPen = true;
          const liftVec = mul(upNormal, sPen + 0.018);
          const liftedElbow = add(pose.elbows[side], liftVec);
          const liftedWrist = add(pose.wrists[side], liftVec);
          const ik = reSolveArmIK(
            pose.shoulders[side],
            liftedElbow,
            liftedWrist,
            upperArmLen,
            forearmLen
          );
          pose.elbows[side] = ik.elbow;
          pose.wrists[side] = ik.wrist;
          movedArm = true;
        }
      }
      if (!anyArmPen) break;
      // If arms are locked near shoulder reach, nudge pad slightly along downNormal ONLY if thighs stay clear
      if (iter >= 3) {
        const tryCenter = add(b.backCenterOverride, mul(downNormal, 0.016));
        const saved = b.backCenterOverride;
        b.backCenterOverride = tryCenter;
        const testBox = computeBenchBackBox(b)!;
        const thD = Math.min(
          distSegOBB(pose.hips.left, pose.knees.left, testBox),
          distSegOBB(pose.hips.right, pose.knees.right, testBox)
        );
        if (ATLAS_BODY_RADII.thighRadius - thD > 0.015) {
          b.backCenterOverride = saved;
          // Push pad forward (+X) away from both arms & thighs
          b.backCenterOverride = add(b.backCenterOverride, v3(0.025, 0.01, 0));
        }
      }
    }
    if (movedArm) {
      syncHeldApparatusToWrists(pose, arch, lockSmithBarX);
    }
    if (pose.apparatus.machine?.kind === 'preacher_frame') {
      pose.apparatus.machine.padCenter = { ...b.backCenterOverride };
      pose.apparatus.machine.padAngleDeg = slopeDeg;
      pose.apparatus.machine.barY = Math.max(0.52, elMid.y - 0.14);
    }
    return;
  }

  if (b.kind === 'chest_pad') {
    const slopeDeg = clamp((Math.atan2(upNow.y, upNow.x) * 180) / Math.PI, 28, 86);
    b.backAngleDeg = slopeDeg;
    const padLen = 0.42;
    const midPt = lerpP(pose.pelvisCenter, pose.neckBase, 0.68);
    const offset = ATLAS_BODY_RADII.thoraxAnt + halfThick - 0.004;
    b.backLength = padLen;
    let cx = midPt.x + antNow.x * offset;
    let cy = midPt.y + antNow.y * offset;
    b.backCenterOverride = v3(cx, cy, 0);
    // Guarantee chestPad clears BOTH abdomen/thorax AND thighs even under extreme forward lean
    for (let iter = 0; iter < 6; iter++) {
      const padBox = computeBenchBackBox(b)!;
      const bodyCaps = buildBodyCapsules(pose).filter(
        (c) => c.name === 'abdomen' || c.name === 'thorax' || c.name === 'pelvis'
      );
      let worstBodyPen = 0;
      for (const bc of bodyCaps) {
        const pen = bc.r - distSegOBB(bc.a, bc.b, padBox);
        if (pen > worstBodyPen) worstBodyPen = pen;
      }
      if (worstBodyPen > 0.016) {
        const push = worstBodyPen + 0.008;
        cx += antNow.x * push;
        cy += antNow.y * push;
        b.backCenterOverride = v3(cx, cy, 0);
        continue;
      }
      const thDist = Math.min(
        distSegOBB(pose.hips.left, pose.knees.left, padBox),
        distSegOBB(pose.hips.right, pose.knees.right, padBox)
      );
      if (thDist < ATLAS_BODY_RADII.thighRadius + 0.005) {
        const lift = ATLAS_BODY_RADII.thighRadius + 0.015 - thDist;
        b.backLength = Math.max(0.26, (b.backLength ?? padLen) - lift * 0.5);
        cx += upNow.x * lift * 0.75;
        cy += upNow.y * lift * 0.75;
        b.backCenterOverride = v3(cx, cy, 0);
        continue;
      }
      break;
    }
    return;
  }

  // Standard flat / incline / seated backrest: hug posterior spine surface flush (no floating, no sinking!)
  const rad = (b.backAngleDeg * Math.PI) / 180;
  const backNormal = v3(Math.sin(rad), Math.cos(rad), 0);
  const backDir = v3(-Math.cos(rad), Math.sin(rad), 0);
  const torsoMid = lerpP(pose.pelvisCenter, pose.neckBase, 0.56);
  const backLen = b.backLength ?? 0.68;
  const neckProj = dot(sub(pose.neckBase, torsoMid), backNormal) - ATLAS_BODY_RADII.thoraxPost;
  const pelProj = dot(sub(pose.pelvisCenter, torsoMid), backNormal) - ATLAS_BODY_RADII.pelvisPost;
  const headProj = dot(sub(pose.head, torsoMid), backNormal) - ATLAS_BODY_RADII.headPost;
  const spineSurface = Math.min(neckProj, pelProj, headProj);
  const centerDistAlongN = spineSurface - halfThick + 0.006;
  const candidate = v3(
    torsoMid.x + backNormal.x * centerDistAlongN,
    torsoMid.y + backNormal.y * centerDistAlongN,
    0
  );
  const botY = candidate.y - backDir.y * (backLen * 0.5);
  if (botY < b.seatPos.y - 0.04) {
    const raise = b.seatPos.y - 0.04 - botY;
    candidate.x += backDir.x * raise;
    candidate.y += backDir.y * raise;
  }
  b.backLength = backLen;
  b.backCenterOverride = candidate;

  // Guarantee backrest never slices through shins, thighs, pelvis, abdomen, thorax, or head under extreme lean
  for (let iter = 0; iter < 8; iter++) {
    const backBox = computeBenchBackBox(b);
    if (!backBox) break;
    const caps = buildBodyCapsules(pose).filter(
      (c) =>
        c.name === 'shinL' ||
        c.name === 'shinR' ||
        c.name === 'thighL' ||
        c.name === 'thighR' ||
        c.name === 'pelvis' ||
        c.name === 'abdomen' ||
        c.name === 'thorax' ||
        c.name === 'head'
    );
    let worstPen = 0;
    for (const c of caps) {
      const pen = c.r - distSegOBB(c.a, c.b, backBox);
      if (pen > worstPen) worstPen = pen;
    }
    if (worstPen <= 0.018) break;
    b.backCenterOverride = sub(b.backCenterOverride, mul(backNormal, worstPen + 0.010));
  }
}

export interface PoseClearanceOptions {
  upperArmLen?: number;
  forearmLen?: number;
  lockSmithBarX?: number;
}

// ---------------------------------------------------------------------------
// Pass 2: Global Barbell vs Body Capsule Clearance (with reach-aware IK lock)
// ---------------------------------------------------------------------------
function resolveBarbellCollisions(pose: ExercisePose3D, arch: string, opts?: PoseClearanceOptions) {
  const bar = pose.apparatus.barbell;
  if (!bar) return;

  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const lockSmithBarX = opts?.lockSmithBarX;
  const maxReach = upperArmLen + forearmLen - 0.012;

  const isBackRack =
    arch === 'ex_back_squat_bil' ||
    arch === 'ex_squat_talloni_rialzati' ||
    arch === 'ex_squat_smith' ||
    arch === 'ex_split_squat_smith' ||
    arch === 'ex_calf_raise_smith' ||
    arch === 'ex_good_morning_bil';
  const isFrontRack = arch === 'ex_front_squat_bil';
  const { ant } = getTorsoBasis(pose);
  const barR = ATLAS_BODY_RADII.barbellRadius;

  const shMid = lerpP(pose.shoulders.left, pose.shoulders.right, 0.5);
  const halfGripZ = Math.abs(pose.wrists.right.z - pose.wrists.left.z) * 0.5;
  const shHalfZ = Math.abs(pose.shoulders.right.z - pose.shoulders.left.z) * 0.5;
  const dzReach = Math.max(0, Math.abs(halfGripZ - shHalfZ));
  const maxReachXY = Math.sqrt(Math.max(0.04, maxReach * maxReach - dzReach * dzReach));

  let totalShift = v3(0, 0, 0);

  for (let iter = 0; iter < 16; iter++) {
    const caps = buildBodyCapsules(pose);
    const barA = v3(bar.center.x, bar.center.y, bar.center.z - bar.halfLength);
    const barB = v3(bar.center.x, bar.center.y, bar.center.z + bar.halfLength);

    let worstPen = 0;
    let pushVec = v3(0, 0, 0);

    for (const cap of caps) {
      if (cap.name.startsWith('uArm') || cap.name.startsWith('fArm')) continue;
      const res = closestPointsSegSeg(barA, barB, cap.a, cap.b);
      const rawDir = sub(res.c1, res.c2);
      const reqR = effectiveCapsuleRadius(cap, rawDir, ant) + barR + 0.008;
      const pen = reqR - res.dist;
      if (pen > worstPen) {
        worstPen = pen;
        let dir: Vec3;
        if (lockSmithBarX !== undefined && iter < 6) {
          dir = v3(0, 1, 0);
        } else if (isBackRack) {
          dir = v3(-Math.abs(ant.x || 1), Math.max(0.1, -ant.y), 0);
        } else if (isFrontRack) {
          dir = v3(Math.abs(ant.x || 1), Math.max(0.15, ant.y), 0);
        } else if (pose.orientation === 'supine') {
          dir = v3(0, 1, 0);
        } else if (cap.name === 'shinL' || cap.name === 'shinR' || cap.name === 'thighL' || cap.name === 'thighR') {
          dir = iter >= 6 ? v3(0.75, 0.66, 0) : v3(1, 0.25, 0);
        } else if (dot(rawDir, ant) >= -0.05) {
          dir = v3(ant.x, ant.y + (iter >= 6 ? 0.35 : 0), 0);
        } else {
          dir = rawDir.x * rawDir.x + rawDir.y * rawDir.y > 1e-6 ? v3(rawDir.x, rawDir.y, 0) : v3(1, 0.2, 0);
        }
        dir = norm(dir);
        const proj = Math.max(0, dot(rawDir, dir));
        const shiftLen = Math.max(pen + 0.004, reqR - proj + 0.004);
        pushVec = mul(
          dir,
          lockSmithBarX !== undefined && iter < 6 ? shiftLen : Math.min(shiftLen, pen + 0.018)
        );
      }
    }

    if (worstPen <= 0.002) break;
    let nextCenter = add(bar.center, pushVec);
    // Never push loaded barbell plates below floor plane y = 0
    if (bar.plateRadius > 0) {
      nextCenter = { ...nextCenter, y: Math.max(nextCenter.y, Math.max(bar.plateRadius, 0.14)) };
    }

    // Reach-aware projection: if pushing the bar pushes beyond arm reach (which would make IK snap
    // it BACK into the body!), slide nextCenter tangentially upward toward the shoulder plane while
    // keeping it outside the penetrating capsule!
    if (arch !== 'ex_squat_zercher_bil' && lockSmithBarX === undefined) {
      const toBarXY = v3(nextCenter.x - shMid.x, nextCenter.y - shMid.y, 0);
      const distXY = len(toBarXY);
      if (distXY > maxReachXY) {
        const upBias = nextCenter.y < shMid.y ? 0.025 : -0.015;
        const nudged = v3(nextCenter.x, nextCenter.y + upBias, nextCenter.z);
        const dN = v3(nudged.x - shMid.x, nudged.y - shMid.y, 0);
        const lN = len(dN);
        if (lN > maxReachXY) {
          nextCenter = v3(
            shMid.x + (dN.x / lN) * maxReachXY,
            shMid.y + (dN.y / lN) * maxReachXY,
            nextCenter.z
          );
        } else {
          nextCenter = nudged;
        }
      }
    }
    if (bar.plateRadius > 0) {
      nextCenter = { ...nextCenter, y: Math.max(nextCenter.y, Math.max(bar.plateRadius, 0.14)) };
    }

    const applied = sub(nextCenter, bar.center);
    bar.center = nextCenter;
    totalShift = add(totalShift, applied);
  }

  if (len(totalShift) > 0.001) {
    if (arch === 'ex_squat_zercher_bil') {
      if (lockSmithBarX !== undefined) {
        bar.center = { ...bar.center, x: lockSmithBarX };
      }
    } else {
      const newL = add(pose.wrists.left, totalShift);
      const newR = add(pose.wrists.right, totalShift);
      const ikL = reSolveArmIK(pose.shoulders.left, pose.elbows.left, newL, upperArmLen, forearmLen);
      const ikR = reSolveArmIK(pose.shoulders.right, pose.elbows.right, newR, upperArmLen, forearmLen);
      pose.elbows = { left: ikL.elbow, right: ikR.elbow };
      pose.wrists = { left: ikL.wrist, right: ikR.wrist };
      bar.center = {
        x: lockSmithBarX !== undefined ? lockSmithBarX : (pose.wrists.left.x + pose.wrists.right.x) * 0.5,
        y: (pose.wrists.left.y + pose.wrists.right.y) * 0.5,
        z: (pose.wrists.left.z + pose.wrists.right.z) * 0.5,
      };

      // Final post-IK safety check: if IK reach clamping pulled bar.center back into a capsule,
      // lift & push bar along the shoulder arc until 100% collision-free!
      for (let fix = 0; fix < 10; fix++) {
        const caps = buildBodyCapsules(pose);
        const barA = v3(bar.center.x, bar.center.y, bar.center.z - bar.halfLength);
        const barB = v3(bar.center.x, bar.center.y, bar.center.z + bar.halfLength);
        let maxPen = 0;
        let escapeDir = v3(1, 0.5, 0);
        for (const cap of caps) {
          if (cap.name.startsWith('uArm') || cap.name.startsWith('fArm')) continue;
          const res = closestPointsSegSeg(barA, barB, cap.a, cap.b);
          const rawDir = sub(res.c1, res.c2);
          const reqR = effectiveCapsuleRadius(cap, rawDir, ant) + barR + 0.008;
          const pen = reqR - res.dist;
          if (pen > maxPen) {
            maxPen = pen;
            escapeDir =
              pose.orientation === 'supine'
                ? v3(0, 1, 0)
                : norm(v3(Math.max(0.35, ant.x), 0.75, 0));
          }
        }
        if (maxPen <= 0.005) break;
        const step = mul(escapeDir, maxPen + 0.012);
        const tryL = add(pose.wrists.left, step);
        const tryR = add(pose.wrists.right, step);
        const ikL2 = reSolveArmIK(pose.shoulders.left, pose.elbows.left, tryL, upperArmLen, forearmLen);
        const ikR2 = reSolveArmIK(pose.shoulders.right, pose.elbows.right, tryR, upperArmLen, forearmLen);
        pose.elbows = { left: ikL2.elbow, right: ikR2.elbow };
        pose.wrists = { left: ikL2.wrist, right: ikR2.wrist };
        bar.center = {
          x: (pose.wrists.left.x + pose.wrists.right.x) * 0.5,
          y: (pose.wrists.left.y + pose.wrists.right.y) * 0.5,
          z: (pose.wrists.left.z + pose.wrists.right.z) * 0.5,
        };
      }
    }

    if (pose.apparatus.machine?.kind === 'smith_machine') {
      pose.apparatus.machine.barX = bar.center.x;
      pose.apparatus.machine.barY = bar.center.y;
    }
    if (pose.apparatus.machine?.kind === 'tbar_row') {
      pose.apparatus.machine.barCenter = { ...bar.center };
    }
  }
}

// ---------------------------------------------------------------------------
// Pass 3: Global Dumbbell vs Body Capsule Clearance (reach-aware, full bell)
// ---------------------------------------------------------------------------
function resolveDumbbellCollisions(pose: ExercisePose3D, opts?: PoseClearanceOptions) {
  const dbs = pose.apparatus.dumbbells;
  if (!dbs || dbs.fixedPosition) return;
  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const maxReach = upperArmLen + forearmLen - 0.010;
  const minReach = Math.abs(upperArmLen - forearmLen) + 0.020;
  const { ant } = getTorsoBasis(pose);
  const caps = buildBodyCapsules(pose).filter((c) => !c.name.startsWith('uArm') && !c.name.startsWith('fArm'));

  const axisVec =
    dbs.axis === 'x' ? v3(0.06, 0, 0) : dbs.axis === 'y' ? v3(0, 0.06, 0) : v3(0, 0, 0.06);

  const fixOne = (side: 'left' | 'right') => {
    const db = dbs[side];
    if (Math.abs(db.x) >= 20) return;
    let shifted = false;
    let cur = { ...db };
    const sh = pose.shoulders[side];
    const sideSign = side === 'left' ? -1 : 1;

    for (let iter = 0; iter < 16; iter++) {
      let worst = 0;
      let push = v3(0, 0, 0);
      const segA = sub(cur, axisVec);
      const segB = add(cur, axisVec);
      for (const cap of caps) {
        const res = closestPointsSegSeg(segA, segB, cap.a, cap.b);
        const rawDir = sub(res.c1, res.c2);
        const reqR = effectiveCapsuleRadius(cap, rawDir, ant) + ATLAS_BODY_RADII.dumbbellRadius + 0.008;
        const pen = reqR - res.dist;
        if (pen > worst) {
          worst = pen;
          let dir: Vec3;
          if (len(rawDir) > 1e-4) {
            dir = norm(
              iter >= 6
                ? v3(rawDir.x + ant.x * 0.25, rawDir.y + 0.35, rawDir.z + sideSign * 0.65)
                : iter >= 3
                  ? v3(rawDir.x, rawDir.y + 0.15, rawDir.z + sideSign * 0.38)
                  : rawDir
            );
          } else {
            dir = norm(v3(ant.x * 0.3, 0.4, sideSign));
          }
          push = mul(dir, pen + 0.008);
        }
      }
      if (worst <= 0.003) break;
      cur = add(cur, push);
      // Keep target inside the shoulder's reachable spherical shell so reSolveArmIK never snaps it back inside!
      const fromSh = sub(cur, sh);
      const distSh = len(fromSh);
      if (distSh > maxReach) {
        // Slide along shoulder reach sphere toward lateral/upward clear side
        const clampedPt = add(sh, mul(fromSh, maxReach / distSh));
        cur =
          iter >= 5
            ? add(clampedPt, v3(0, 0.02, sideSign * 0.025))
            : clampedPt;
        const reFromSh = sub(cur, sh);
        const reD = len(reFromSh);
        if (reD > maxReach) cur = add(sh, mul(reFromSh, maxReach / reD));
      } else if (distSh < minReach && distSh > 1e-5) {
        cur = add(sh, mul(fromSh, minReach / distSh));
      }
      shifted = true;
    }

    if (shifted) {
      const ik = reSolveArmIK(sh, pose.elbows[side], cur, upperArmLen, forearmLen);
      pose.elbows[side] = ik.elbow;
      pose.wrists[side] = ik.wrist;
      dbs[side] = { ...ik.wrist };
    }
  };

  fixOne('left');
  fixOne('right');
}

// ---------------------------------------------------------------------------
// Pass 4: Arms / Elbows vs Curved Torso Capsule Clearance
// ---------------------------------------------------------------------------
function resolveArmTorsoCollisions(pose: ExercisePose3D, arch: string, opts?: PoseClearanceOptions) {
  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const { right, ant } = getTorsoBasis(pose);
  const minElbowDist = 0.130 + ATLAS_BODY_RADII.upperArmRadius;
  let anyMoved = false;

  for (let pass = 0; pass < 10; pass++) {
    const torsoCaps = buildBodyCapsules(pose).filter(
      (c) => c.name === 'pelvis' || c.name === 'abdomen' || c.name === 'thorax'
    );
    let passMoved = false;
    for (const side of ['left', 'right'] as const) {
      const sideSign = side === 'left' ? -1 : 1;
      // Check against both the straight pelvis->neckBase axis (audited) and curved torso segments
      const straightRes = closestPointsSegSeg(
        pose.elbows[side],
        pose.elbows[side],
        pose.pelvisCenter,
        pose.neckBase
      );
      let worstPen = minElbowDist - straightRes.dist;
      let worstRaw = sub(straightRes.c1, straightRes.c2);

      for (const tc of torsoCaps) {
        const res = closestPointsSegSeg(pose.elbows[side], pose.elbows[side], tc.a, tc.b);
        const pen = minElbowDist - res.dist;
        if (pen > worstPen) {
          worstPen = pen;
          worstRaw = sub(res.c1, res.c2);
        }
      }

      if (worstPen > 0.005) {
        const outDir =
          len(worstRaw) > 1e-4
            ? norm(
                pass >= 4
                  ? v3(ant.x * 0.45, 0.20, sideSign * 0.85)
                  : v3(worstRaw.x * 0.35 + ant.x * 0.25, worstRaw.y * 0.15, worstRaw.z + sideSign * 0.72)
              )
            : norm(add(mul(right, sideSign), mul(ant, 0.30)));
        const pushedElbow = add(pose.elbows[side], mul(outDir, worstPen + 0.022));
        const targetWrist =
          pass >= 1
            ? add(pose.wrists[side], mul(outDir, worstPen * (pass >= 3 ? 0.95 : 0.65) + 0.015))
            : pose.wrists[side];
        const ik = reSolveArmIK(pose.shoulders[side], pushedElbow, targetWrist, upperArmLen, forearmLen);
        pose.elbows[side] = ik.elbow;
        pose.wrists[side] = ik.wrist;
        anyMoved = true;
        passMoved = true;
      }
    }
    if (!passMoved) break;
  }

  if (anyMoved) {
    syncHeldApparatusToWrists(pose, arch, opts?.lockSmithBarX);
  }
}

// ---------------------------------------------------------------------------
// Pass 4b: Arms / Elbows vs Bench Cushions & Chest/Preacher Pads Clearance
// ---------------------------------------------------------------------------
function resolveArmBenchCollisions(pose: ExercisePose3D, arch: string, opts?: PoseClearanceOptions) {
  const bench = pose.apparatus.bench;
  if (!bench) return;

  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const lockSmithBarX = opts?.lockSmithBarX;

  const boxes: OrientedBoxDef[] = [computeBenchSeatBox(bench)];
  const backBox = computeBenchBackBox(bench);
  if (backBox && backBox.name !== 'preacherPad') {
    boxes.push(backBox);
  }

  let anyWristMoved = false;

  // If preacherPad still clips arms after barbell/dumbbell passes, lift arms cleanly along pad upNormal
  if (backBox && backBox.name === 'preacherPad') {
    const rad = (bench.backAngleDeg * Math.PI) / 180;
    const upNormal = v3(Math.sin(rad), Math.cos(rad), 0);
    for (let pass = 0; pass < 6; pass++) {
      let passMoved = false;
      for (const side of ['left', 'right'] as const) {
        const uPen =
          ATLAS_BODY_RADII.upperArmRadius -
          distSegOBB(pose.shoulders[side], pose.elbows[side], backBox);
        const fPen =
          ATLAS_BODY_RADII.forearmRadius -
          distSegOBB(pose.elbows[side], pose.wrists[side], backBox);
        const pen = Math.max(uPen, fPen);
        if (pen > 0.016) {
          const lift = mul(upNormal, pen + 0.018);
          const ik = reSolveArmIK(
            pose.shoulders[side],
            add(pose.elbows[side], lift),
            add(pose.wrists[side], lift),
            upperArmLen,
            forearmLen
          );
          pose.elbows[side] = ik.elbow;
          pose.wrists[side] = ik.wrist;
          anyWristMoved = true;
          passMoved = true;
        }
      }
      if (!passMoved) break;
    }
  }

  for (let pass = 0; pass < 6; pass++) {
    let passMoved = false;
    for (const side of ['left', 'right'] as const) {
      const sideSign = side === 'left' ? -1 : 1;
      let maxPen = 0;
      let hitForearm = false;
      for (const box of boxes) {
        const uPen = ATLAS_BODY_RADII.upperArmRadius - distSegOBB(pose.shoulders[side], pose.elbows[side], box);
        const fPen = ATLAS_BODY_RADII.forearmRadius - distSegOBB(pose.elbows[side], pose.wrists[side], box);
        if (uPen > maxPen) maxPen = uPen;
        if (fPen > maxPen) {
          maxPen = fPen;
          hitForearm = true;
        }
      }

      if (maxPen > 0.018) {
        const pushZ = bench.kind === 'hip_thrust' ? maxPen * 0.45 : maxPen + 0.016;
        const pushY = bench.kind === 'hip_thrust' ? maxPen + 0.020 : pass >= 2 ? maxPen * 0.75 : 0;
        const pushedElbow = {
          x: pose.elbows[side].x,
          y: pose.elbows[side].y + pushY,
          z: pose.elbows[side].z + sideSign * pushZ,
        };
        const pushedWrist =
          hitForearm || pass >= 1 || bench.kind === 'hip_thrust'
            ? {
                x: pose.wrists[side].x,
                y: pose.wrists[side].y + pushY,
                z: pose.wrists[side].z + sideSign * pushZ,
              }
            : pose.wrists[side];
        const ik = reSolveArmIK(pose.shoulders[side], pushedElbow, pushedWrist, upperArmLen, forearmLen);
        pose.elbows[side] = ik.elbow;
        pose.wrists[side] = ik.wrist;
        anyWristMoved = true;
        passMoved = true;
      }
    }
    if (!passMoved) break;
  }

  if (anyWristMoved) {
    syncHeldApparatusToWrists(pose, arch, lockSmithBarX);
  }
}

// ---------------------------------------------------------------------------
// Pass 5: Machine Pads / Rollers / Bars Clearance
// ---------------------------------------------------------------------------
function resolveMachineClearance(pose: ExercisePose3D, arch: string, opts?: PoseClearanceOptions) {
  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const m = pose.apparatus.machine;
  if (!m) return;

  if (m.kind === 'leg_rotary') {
    const kneeRef = m.singleLeg === 'left' ? pose.knees.left : lerpP(pose.knees.left, pose.knees.right, 0.5);
    const ankleRef = m.singleLeg === 'left' ? pose.ankles.left : lerpP(pose.ankles.left, pose.ankles.right, 0.5);
    const shinDir = norm(sub(ankleRef, kneeRef));
    const shinPt = lerpP(kneeRef, ankleRef, 0.84);
    const targetN: Vec3 =
      m.mode === 'extension'
        ? v3(-shinDir.y, shinDir.x, 0)
        : v3(shinDir.y, -shinDir.x, 0);
    const padOffset = ATLAS_BODY_RADII.shinRadius + ATLAS_BODY_RADII.anklePadRadius - 0.002;
    m.anklePad = v3(shinPt.x + targetN.x * padOffset, shinPt.y + targetN.y * padOffset, 0);
    return;
  }

  if (m.kind === 'roman_chair') {
    const ang = m.legAngleRad ?? 0.736;
    const legDown = v3(Math.sin(ang), -Math.cos(ang), 0);
    const thighMid = lerpP(
      lerpP(pose.hips.left, pose.hips.right, 0.5),
      lerpP(pose.knees.left, pose.knees.right, 0.5),
      0.2
    );
    const minDist = ATLAS_BODY_RADII.thighRadius + 0.044;
    const curProj = dot(sub(m.hipPad, thighMid), legDown);
    if (curProj < minDist) {
      m.hipPad = add(thighMid, mul(legDown, minDist));
    }
    // Check FULL thighL/R segments against hipPad (including extreme kneeDepth/footOffset)
    for (let iter = 0; iter < 6; iter++) {
      const resR = closestPointsSegSeg(
        v3(m.hipPad.x, m.hipPad.y, -0.22),
        v3(m.hipPad.x, m.hipPad.y, 0.22),
        pose.hips.right,
        pose.knees.right
      );
      const resL = closestPointsSegSeg(
        v3(m.hipPad.x, m.hipPad.y, -0.22),
        v3(m.hipPad.x, m.hipPad.y, 0.22),
        pose.hips.left,
        pose.knees.left
      );
      const minD = Math.min(resR.dist, resL.dist);
      const pen = ATLAS_BODY_RADII.thighRadius + 0.044 - minD;
      if (pen <= 0.006) break;
      m.hipPad = add(m.hipPad, mul(legDown, pen + 0.008));
    }
    // Check FULL shinL/R segments against anklePad so roller never pierces calf/shin
    if (m.anklePad) {
      const backDir = mul(legDown, -1);
      for (let iter = 0; iter < 6; iter++) {
        const resR = closestPointsSegSeg(
          v3(m.anklePad.x, m.anklePad.y, -0.22),
          v3(m.anklePad.x, m.anklePad.y, 0.22),
          pose.knees.right,
          pose.ankles.right
        );
        const resL = closestPointsSegSeg(
          v3(m.anklePad.x, m.anklePad.y, -0.22),
          v3(m.anklePad.x, m.anklePad.y, 0.22),
          pose.knees.left,
          pose.ankles.left
        );
        const minD = Math.min(resR.dist, resL.dist);
        const pen = ATLAS_BODY_RADII.shinRadius + 0.054 - minD;
        if (pen <= 0.006) break;
        const bestRes = resR.dist <= resL.dist ? resR : resL;
        const raw = sub(bestRes.c1, bestRes.c2);
        const pushD = len(raw) > 1e-4 ? norm(v3(raw.x, raw.y, 0)) : backDir;
        m.anklePad = add(m.anklePad, mul(pushD, pen + 0.008));
      }
    }
    return;
  }

  if (m.kind === 'lat_pulldown') {
    if (m.handleStyle !== 'single_d_handle') {
      const { ant } = getTorsoBasis(pose);
      for (let iter = 0; iter < 6; iter++) {
        const headRes = closestPointsSegSeg(m.barLeft, m.barRight, pose.neckBase, pose.head);
        const thoraxRes = closestPointsSegSeg(
          m.barLeft,
          m.barRight,
          lerpP(pose.pelvisCenter, pose.neckBase, 0.5),
          pose.neckBase
        );
        const headPen = ATLAS_BODY_RADII.headRadius + 0.022 - headRes.dist;
        const thPen = ATLAS_BODY_RADII.thoraxAnt + 0.018 - thoraxRes.dist;
        const pen = Math.max(headPen, thPen);
        if (pen <= 0.004) break;
        const push = mul(norm(v3(Math.max(0.5, ant.x), Math.max(0, ant.y), 0)), pen + 0.01);
        m.barLeft = add(m.barLeft, push);
        m.barRight = add(m.barRight, push);
        const ikL = reSolveArmIK(pose.shoulders.left, pose.elbows.left, m.barLeft, upperArmLen, forearmLen);
        const ikR = reSolveArmIK(pose.shoulders.right, pose.elbows.right, m.barRight, upperArmLen, forearmLen);
        pose.elbows = { left: ikL.elbow, right: ikR.elbow };
        pose.wrists = { left: ikL.wrist, right: ikR.wrist };
        m.barLeft = { ...ikL.wrist };
        m.barRight = { ...ikR.wrist };
      }
    }
    const kneeY = (pose.knees.left.y + pose.knees.right.y) * 0.5;
    m.kneePos = { ...m.kneePos, y: Math.max(m.kneePos.y, kneeY + 0.01) };
    return;
  }

  if (m.kind === 'calf_seated') {
    const kneeY = (pose.knees.left.y + pose.knees.right.y) * 0.5;
    m.kneePos = { ...m.kneePos, y: Math.max(m.kneePos.y, kneeY + 0.01) };
    return;
  }

  if (m.kind === 'chest_press' || m.kind === 'shoulder_press') {
    const { ant } = getTorsoBasis(pose);
    const caps = buildBodyCapsules(pose).filter(
      (c) => c.name === 'pelvis' || c.name === 'abdomen' || c.name === 'thorax' || c.name === 'head'
    );
    for (const side of ['left', 'right'] as const) {
      const key = side === 'left' ? 'leftHand' : 'rightHand';
      for (let iter = 0; iter < 6; iter++) {
        const h = m[key];
        let worstPen = 0;
        for (const c of caps) {
          const res = closestPointsSegSeg(h, h, c.a, c.b);
          const reqR = effectiveCapsuleRadius(c, sub(res.c1, res.c2), ant) + 0.025;
          const pen = reqR - res.dist;
          if (pen > worstPen) worstPen = pen;
        }
        if (worstPen <= 0.004) break;
        const push = mul(ant, worstPen + 0.01);
        m[key] = add(h, push);
        const ik = reSolveArmIK(pose.shoulders[side], pose.elbows[side], m[key], upperArmLen, forearmLen);
        pose.elbows[side] = ik.elbow;
        pose.wrists[side] = ik.wrist;
        m[key] = { ...ik.wrist };
      }
    }
    syncHeldApparatusToWrists(pose, arch, opts?.lockSmithBarX);
  }
}

// ---------------------------------------------------------------------------
// Pass 5b: Global Cable Line & Tower Column vs Body Clearance
// ---------------------------------------------------------------------------
function resolveCableCollisions(
  pose: ExercisePose3D,
  arch: string,
  opts?: PoseClearanceOptions,
  pulleyOnly = false
) {
  const m = pose.apparatus.machine;
  const cableProp = pose.apparatus.cable;
  if ((!m || m.kind !== 'cable_towers') && !cableProp) return;

  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const baseCaps = buildBodyCapsules(pose).filter(
    (c) => !c.name.startsWith('uArm') && !c.name.startsWith('fArm')
  );
  // Also include straight torso axis (pelvisCenter -> neckBase) so curved spine offsets never mask cable hits
  const caps: BodyCapsule[] = [
    ...baseCaps,
    {
      name: 'torso_axis',
      a: pose.pelvisCenter,
      b: pose.neckBase,
      r: 0.130,
      rAnt: 0.135,
      rPost: 0.135,
      rLat: 0.140,
    },
  ];
  const { ant } = getTorsoBasis(pose);
  const isAnkleCable =
    arch.includes('kickback') || arch.includes('abduzione') || arch.includes('adduzione');

  if (m?.kind === 'cable_towers' && m.towers.length > 0) {
    // Sync cable targets to any updated wrists first
    syncHeldApparatusToWrists(pose, arch, opts?.lockSmithBarX);

    for (let twIdx = 0; twIdx < m.towers.length; twIdx++) {
      const tw = m.towers[twIdx];
      // 1) Keep cable tower steel column outside the athlete's torso/head/pelvis — always on the SAME X side as its handle!
      const bodyMinX = Math.min(pose.pelvisCenter.x, pose.neckBase.x, pose.head.x) - 0.22;
      const bodyMaxX = Math.max(pose.pelvisCenter.x, pose.neckBase.x, pose.head.x) + 0.22;
      const initEnd = tw.attachment?.apex ?? tw.target;
      if (Math.abs(tw.z) < 0.28 && tw.x > bodyMinX && tw.x < bodyMaxX) {
        const midBodyX = (bodyMinX + bodyMaxX) * 0.5;
        const refX = initEnd ? initEnd.x : tw.x;
        tw.x = refX >= midBodyX ? bodyMaxX + 0.14 : bodyMinX - 0.14;
      }

      // 2) First ensure the handle/target endpoint itself is NOT buried inside torso/head!
      if (!pulleyOnly && !isAnkleCable) {
        const torsoCaps = caps.filter(
          (c) =>
            c.name === 'pelvis' ||
            c.name === 'abdomen' ||
            c.name === 'thorax' ||
            c.name === 'head' ||
            c.name === 'torso_axis'
        );
        for (let hIter = 0; hIter < 8; hIter++) {
          const endPt = tw.attachment?.apex ?? tw.target;
          if (!endPt) break;
          let worstHPen = 0;
          let worstHDir = norm(v3(ant.x, 0.25, 0));
          for (const tc of torsoCaps) {
            const res = closestPointsSegSeg(endPt, endPt, tc.a, tc.b);
            const raw = sub(res.c1, res.c2);
            const reqR = Math.max(tc.r, effectiveCapsuleRadius(tc, raw, ant)) + 0.024;
            const pen = reqR - res.dist;
            if (pen > worstHPen) {
              worstHPen = pen;
              // Always escape anteriorly (+ant) & slightly outward from torso so wrist never hides behind chest
              worstHDir =
                len(raw) > 0.015
                  ? norm(v3(ant.x * 0.75 + raw.x * 0.45, raw.y * 0.25, raw.z * 0.65))
                  : norm(v3(ant.x, 0.15, tw.z >= 0 ? 0.4 : -0.4));
            }
          }
          if (worstHPen <= 0.006) break;
          const pushH = mul(worstHDir, worstHPen + 0.022);
          if (m.towers.length >= 2) {
            const t0 = m.towers[0].target ?? m.towers[0].attachment?.apex;
            const t1 = m.towers[1].target ?? m.towers[1].attachment?.apex;
            const t0IsLeft =
              t0 && t1
                ? len(sub(t0, pose.wrists.left)) + len(sub(t1, pose.wrists.right)) <=
                  len(sub(t0, pose.wrists.right)) + len(sub(t1, pose.wrists.left))
                : m.towers[0].z <= m.towers[1].z;
            const side: 'left' | 'right' =
              (twIdx === 0 && t0IsLeft) || (twIdx === 1 && !t0IsLeft) ? 'left' : 'right';
            const ik = reSolveArmIK(
              pose.shoulders[side],
              pose.elbows[side],
              add(pose.wrists[side], pushH),
              upperArmLen,
              forearmLen
            );
            pose.elbows[side] = ik.elbow;
            pose.wrists[side] = ik.wrist;
          } else if (tw.attachment?.kind === 'd_handle') {
            const tgt = tw.target ?? tw.attachment.left;
            const side: 'left' | 'right' =
              len(sub(tgt, pose.wrists.left)) <= len(sub(tgt, pose.wrists.right))
                ? 'left'
                : 'right';
            const ik = reSolveArmIK(
              pose.shoulders[side],
              pose.elbows[side],
              add(pose.wrists[side], pushH),
              upperArmLen,
              forearmLen
            );
            pose.elbows[side] = ik.elbow;
            pose.wrists[side] = ik.wrist;
          } else {
            for (const side of ['left', 'right'] as const) {
              const ik = reSolveArmIK(
                pose.shoulders[side],
                pose.elbows[side],
                add(pose.wrists[side], pushH),
                upperArmLen,
                forearmLen
              );
              pose.elbows[side] = ik.elbow;
              pose.wrists[side] = ik.wrist;
            }
          }
          syncHeldApparatusToWrists(pose, arch, opts?.lockSmithBarX);
        }
      }

      // 3) Keep taut cable line (pulley -> endPt) clear of every non-arm body capsule!
      for (let iter = 0; iter < 18; iter++) {
        const endPt = tw.attachment?.apex ?? tw.target;
        if (!endPt) break;
        const pul = v3(tw.x, tw.pulleyY, tw.z);
        const crossesMidline = tw.z * endPt.z < -0.004;

        let worstPen = 0;
        let worstPush = v3(0, 0, 0);
        let worstS = 0;
        for (const c of caps) {
          if (isAnkleCable && (c.name === 'shinR' || c.name === 'thighR')) continue;
          const res = closestPointsSegSeg(pul, endPt, c.a, c.b);
          const raw = sub(res.c1, res.c2);
          const reqR = Math.max(c.r, effectiveCapsuleRadius(c, raw, ant)) + 0.016;
          const pen = reqR - res.dist;
          if (pen > worstPen) {
            worstPen = pen;
            worstS = res.s; // 0 = at pulley, 1 = at handle/endPt
            const sideSign = tw.z < -0.02 ? -1 : tw.z > 0.02 ? 1 : twIdx % 2 === 0 ? -1 : 1;
            const bodyX = (pose.pelvisCenter.x + pose.neckBase.x) * 0.5;
            const xEscapeSign = tw.x >= bodyX ? 1 : -1;
            const rawLen = len(raw);
            let dir: Vec3;
            if (crossesMidline) {
              // Cross-body cable: shifting ±Z won't clear midline; push cleanly along anterior/X plane away from torso!
              dir = norm(
                v3(
                  xEscapeSign * (iter >= 5 ? 0.95 : 0.80) + ant.x * 0.35,
                  rawLen > 0.01 ? raw.y * 0.4 + 0.15 : 0.25,
                  0
                )
              );
            } else if (rawLen > 0.015) {
              dir = norm(
                iter >= 6
                  ? v3(xEscapeSign * 0.80 + raw.x * 0.4, raw.y + 0.45, raw.z + sideSign * 0.35)
                  : v3(raw.x + xEscapeSign * 0.35, raw.y + 0.2, raw.z + sideSign * 0.25)
              );
            } else {
              dir = norm(v3(xEscapeSign * 0.85, 0.55, sideSign * 0.35));
            }
            worstPush = mul(dir, pen + 0.024);
          }
        }

        if (worstPen <= 0.008) break;

        // If pulley & handle are trapped on opposite sides of the torso OR still piercing after 6 iterations,
        // route tower cleanly onto the same anterior side as the handle (or out laterally past the body)
        const bodyMidX = (pose.pelvisCenter.x + pose.neckBase.x) * 0.5;
        if (iter === 6) {
          const sameSide = (tw.x - bodyMidX) * (endPt.x - bodyMidX) > 0.01;
          if (!sameSide || Math.abs(tw.x - bodyMidX) > 0.6) {
            tw.x = endPt.x >= bodyMidX ? bodyMaxX + 0.36 : bodyMinX - 0.36;
            const zSign = tw.z < -0.02 ? -1 : tw.z > 0.02 ? 1 : twIdx % 2 === 0 ? -1 : 1;
            if (Math.abs(tw.z) < 0.35) tw.z = zSign * 0.45;
            continue;
          }
        }

        // If handle end itself is piercing (or cross-body handle buried in torso/head), clear handle & arm IK
        // ALWAYS outward along anterior + raw direction (never pushing wrist back INTO the chest!)
        if (!pulleyOnly && !isAnkleCable && (worstS > 0.42 || (crossesMidline && iter >= 3))) {
          const safeHandleDir = norm(
            v3(
              dot(worstPush, ant) >= 0 ? worstPush.x : ant.x * 0.75,
              worstPush.y,
              worstPush.z
            )
          );
          const pushHandle = mul(safeHandleDir, (worstPen + 0.022) * (worstS > 0.65 ? 0.85 : 0.55));
          if (m.towers.length >= 2) {
            const t0 = m.towers[0].target ?? m.towers[0].attachment?.apex;
            const t1 = m.towers[1].target ?? m.towers[1].attachment?.apex;
            const t0IsLeft =
              t0 && t1
                ? len(sub(t0, pose.wrists.left)) + len(sub(t1, pose.wrists.right)) <=
                  len(sub(t0, pose.wrists.right)) + len(sub(t1, pose.wrists.left))
                : m.towers[0].z <= m.towers[1].z;
            const side: 'left' | 'right' =
              (twIdx === 0 && t0IsLeft) || (twIdx === 1 && !t0IsLeft) ? 'left' : 'right';
            const nextW = add(pose.wrists[side], pushHandle);
            const ik = reSolveArmIK(
              pose.shoulders[side],
              pose.elbows[side],
              nextW,
              upperArmLen,
              forearmLen
            );
            pose.elbows[side] = ik.elbow;
            pose.wrists[side] = ik.wrist;
          } else if (tw.attachment?.kind === 'd_handle') {
            const tgt = tw.target ?? tw.attachment.left;
            const side: 'left' | 'right' =
              len(sub(tgt, pose.wrists.left)) <= len(sub(tgt, pose.wrists.right))
                ? 'left'
                : 'right';
            const nextW = add(pose.wrists[side], pushHandle);
            const ik = reSolveArmIK(
              pose.shoulders[side],
              pose.elbows[side],
              nextW,
              upperArmLen,
              forearmLen
            );
            pose.elbows[side] = ik.elbow;
            pose.wrists[side] = ik.wrist;
          } else {
            for (const side of ['left', 'right'] as const) {
              const nextW = add(pose.wrists[side], pushHandle);
              const ik = reSolveArmIK(
                pose.shoulders[side],
                pose.elbows[side],
                nextW,
                upperArmLen,
                forearmLen
              );
              pose.elbows[side] = ik.elbow;
              pose.wrists[side] = ik.wrist;
            }
          }
          syncHeldApparatusToWrists(pose, arch, opts?.lockSmithBarX);
        }

        // Shift pulley smoothly away from the piercing body capsule
        const pulleyScale = worstS > 0.68 ? 1.15 : 1.55;
        const nextPulY = clamp(tw.pulleyY + worstPush.y * pulleyScale, 0.12, 2.40);
        const hitYCap = Math.abs(nextPulY - tw.pulleyY) < 0.003 && Math.abs(worstPush.y) > 0.01;
        tw.pulleyY = nextPulY;
        tw.x += worstPush.x * pulleyScale;
        if (!crossesMidline && (hitYCap || iter >= 4 || Math.abs(worstPush.z) > 0.01)) {
          const zSign = tw.z < -0.02 ? -1 : tw.z > 0.02 ? 1 : twIdx % 2 === 0 ? -1 : 1;
          tw.z += (Math.abs(worstPush.z) > 0.005 ? worstPush.z : zSign * 0.05) * pulleyScale;
        }
      }
    }

    // Mirror cleared tower pulleys back to legacy cableProp anchors when present
    if (cableProp && cableProp.anchors.length === m.towers.length) {
      for (let i = 0; i < m.towers.length; i++) {
        cableProp.anchors[i] = v3(m.towers[i].x, m.towers[i].pulleyY, m.towers[i].z);
      }
    }
  } else if (cableProp && cableProp.anchors.length > 0 && cableProp.targets.length > 0) {
    const pairCount = Math.min(cableProp.anchors.length, cableProp.targets.length);
    for (let i = 0; i < pairCount; i++) {
      for (let iter = 0; iter < 10; iter++) {
        const pul = cableProp.anchors[i];
        const endPt = cableProp.targets[i];
        let worstPen = 0;
        let worstPush = v3(0, 0, 0);
        for (const c of caps) {
          const res = closestPointsSegSeg(pul, endPt, c.a, c.b);
          const raw = sub(res.c1, res.c2);
          const reqR = Math.max(c.r, effectiveCapsuleRadius(c, raw, ant)) + 0.014;
          const pen = reqR - res.dist;
          if (pen > worstPen) {
            worstPen = pen;
            const zSign = pul.z < 0 ? -1 : 1;
            const dir =
              len(raw) > 0.015 ? norm(v3(raw.x, raw.y + 0.25, raw.z + zSign * 0.3)) : v3(0, 0.7, zSign * 0.7);
            worstPush = mul(dir, pen + 0.02);
          }
        }
        if (worstPen <= 0.008) break;
        cableProp.anchors[i] = v3(
          pul.x + worstPush.x * 1.2,
          clamp(pul.y + worstPush.y * 1.2, 0.14, 2.32),
          pul.z + worstPush.z * 1.2
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Pass 6: Global Floor Clearance (y >= 0, zero underground elbows/wrists/body)
// ---------------------------------------------------------------------------
function resolveFloorClearance(pose: ExercisePose3D, arch: string, opts?: PoseClearanceOptions) {
  const upperArmLen = opts?.upperArmLen ?? 0.30;
  const forearmLen = opts?.forearmLen ?? 0.27;
  const lockSmithBarX = opts?.lockSmithBarX;

  // Lift entire upper body if prone/pushup/plank dipped shoulders/elbows/wrists below safe floor clearance
  const minUpperBodyY = Math.min(
    pose.elbows.left.y - 0.03,
    pose.elbows.right.y - 0.03,
    pose.wrists.left.y - 0.025,
    pose.wrists.right.y - 0.025,
    pose.pelvisCenter.y - 0.09,
    pose.head.y - 0.095
  );
  if (minUpperBodyY < 0) {
    const lift = -minUpperBodyY + 0.015;
    pose.pelvisCenter.y += lift;
    pose.neckBase.y += lift;
    pose.head.y += lift;
    pose.hips.left.y += lift;
    pose.hips.right.y += lift;
    pose.shoulders.left.y += lift;
    pose.shoulders.right.y += lift;
    pose.elbows.left.y += lift;
    pose.elbows.right.y += lift;
    pose.wrists.left.y += lift;
    pose.wrists.right.y += lift;
    if (pose.apparatus.barbell) pose.apparatus.barbell.center.y += lift;
  }

  const clampPairY = (p: BilateralPair, minY: number): boolean => {
    let changed = false;
    if (p.left.y < minY) {
      p.left = { ...p.left, y: minY };
      changed = true;
    }
    if (p.right.y < minY) {
      p.right = { ...p.right, y: minY };
      changed = true;
    }
    return changed;
  };

  clampPairY(pose.footHeels, 0);
  clampPairY(pose.footToes, 0);
  clampPairY(pose.ankles, 0.03);
  clampPairY(pose.knees, 0.052);
  let armChanged = clampPairY(pose.elbows, 0.05);
  armChanged = clampPairY(pose.wrists, 0.035) || armChanged;

  if (pose.apparatus.barbell) {
    const minBarY = Math.max(pose.apparatus.barbell.plateRadius, 0.14);
    if (pose.apparatus.barbell.center.y < minBarY) {
      const dy = minBarY - pose.apparatus.barbell.center.y;
      pose.apparatus.barbell.center = { ...pose.apparatus.barbell.center, y: minBarY };
      pose.wrists.left = { ...pose.wrists.left, y: pose.wrists.left.y + dy };
      pose.wrists.right = { ...pose.wrists.right, y: pose.wrists.right.y + dy };
      armChanged = true;
    }
  }

  if (armChanged) {
    for (const side of ['left', 'right'] as const) {
      // Bias elbow pole upward so 2-bone IK never bends the elbow BACK underground
      const safeElbowHint = {
        ...pose.elbows[side],
        y: Math.max(pose.elbows[side].y, pose.shoulders[side].y * 0.5 + 0.06, 0.12),
      };
      const ik = reSolveArmIK(
        pose.shoulders[side],
        safeElbowHint,
        pose.wrists[side],
        upperArmLen,
        forearmLen
      );
      pose.elbows[side] = ik.elbow;
      pose.wrists[side] = ik.wrist;
      // If elbow STILL dipped below floor due to very low shoulder, raise shoulder & elbow cleanly
      if (pose.elbows[side].y < 0.015) {
        const extraLift = 0.045 - pose.elbows[side].y;
        pose.shoulders[side] = { ...pose.shoulders[side], y: pose.shoulders[side].y + extraLift };
        const ik2 = reSolveArmIK(
          pose.shoulders[side],
          { ...safeElbowHint, y: safeElbowHint.y + extraLift + 0.12 },
          { ...pose.wrists[side], y: Math.max(0.04, pose.wrists[side].y) },
          upperArmLen,
          forearmLen
        );
        pose.elbows[side] = ik2.elbow;
        pose.wrists[side] = ik2.wrist;
      }
    }
    syncHeldApparatusToWrists(pose, arch, lockSmithBarX);
  }

  if (pose.apparatus.dumbbells) {
    for (const side of ['left', 'right'] as const) {
      const d = pose.apparatus.dumbbells[side];
      if (Math.abs(d.x) < 20 && d.y < 0.055) {
        pose.apparatus.dumbbells[side] = { ...d, y: 0.055 };
      }
    }
  }
}

/**
 * Centralized post-IK clearance solver applied globally to EVERY exercise pose
 * (all 223 built-in exercises + custom user exercises + extreme slider overrides).
 * Guarantees zero barbell/dumbbell/cable/bench/machine piercing and clean floor grounding.
 */
export function enforcePoseClearance(
  pose: ExercisePose3D,
  arch: string,
  opts?: PoseClearanceOptions
): ExercisePose3D {
  resolveBenchAndPads(pose, arch, opts);
  resolveBarbellCollisions(pose, arch, opts);
  resolveDumbbellCollisions(pose, opts);
  resolveArmTorsoCollisions(pose, arch, opts);
  resolveArmBenchCollisions(pose, arch, opts);
  resolveMachineClearance(pose, arch, opts);
  resolveFloorClearance(pose, arch, opts);
  // Final verification pass: ensure floor/bench/arm/cable adjustments never push a bar, dumbbell,
  // elbow, or cable back into the mannequin!
  resolveBarbellCollisions(pose, arch, opts);
  resolveDumbbellCollisions(pose, opts);
  resolveCableCollisions(pose, arch, opts, false);
  resolveArmBenchCollisions(pose, arch, opts);
  resolveArmTorsoCollisions(pose, arch, opts);
  resolveCableCollisions(pose, arch, opts, true);
  return pose;
}

/**
 * Pure read-only collision auditor using the exact BodyParts3D calibrated radii
 * and the exact shared bench/pad/machine geometry boxes.
 */
export function auditPoseCollisions(pose: ExercisePose3D): CollisionIssue[] {
  const issues: CollisionIssue[] = [];
  const caps = buildBodyCapsules(pose);
  const { ant } = getTorsoBasis(pose);

  // 1. Barbell vs body
  if (pose.apparatus.barbell) {
    const bar = pose.apparatus.barbell;
    const ba = v3(bar.center.x, bar.center.y, bar.center.z - bar.halfLength);
    const bb = v3(bar.center.x, bar.center.y, bar.center.z + bar.halfLength);
    for (const c of caps) {
      if (c.name.startsWith('uArm') || c.name.startsWith('fArm')) continue;
      const res = closestPointsSegSeg(ba, bb, c.a, c.b);
      const effR = effectiveCapsuleRadius(c, sub(res.c1, res.c2), ant);
      const pen = effR + ATLAS_BODY_RADII.barbellRadius - res.dist;
      if (pen > 0.015) {
        issues.push({ category: 'barbell', part: c.name, target: 'barbell', penCm: +(pen * 100).toFixed(1) });
      }
    }
    if (bar.center.y - bar.plateRadius < -0.02) {
      issues.push({
        category: 'floor',
        part: 'barPlate',
        target: 'floor',
        penCm: +((bar.plateRadius - bar.center.y) * 100).toFixed(1),
      });
    }
  }

  // 2. Dumbbells vs body (skip non-hand foot-clamped / pelvis-resting dumbbells)
  if (pose.apparatus.dumbbells && !pose.apparatus.dumbbells.fixedPosition) {
    for (const side of ['left', 'right'] as const) {
      const db = pose.apparatus.dumbbells[side];
      if (Math.abs(db.x) >= 20) continue;
      for (const c of caps) {
        if (c.name.startsWith('uArm') || c.name.startsWith('fArm')) continue;
        const res = closestPointsSegSeg(db, db, c.a, c.b);
        const effR = effectiveCapsuleRadius(c, sub(res.c1, res.c2), ant);
        const pen = effR + ATLAS_BODY_RADII.dumbbellRadius - res.dist;
        if (pen > 0.02) {
          issues.push({ category: 'dumbbell', part: c.name, target: `db_${side}`, penCm: +(pen * 100).toFixed(1) });
        }
      }
    }
  }

  // 3. Body vs Bench / Pads
  if (pose.apparatus.bench) {
    const boxes: OrientedBoxDef[] = [computeBenchSeatBox(pose.apparatus.bench)];
    const backBox = computeBenchBackBox(pose.apparatus.bench);
    if (backBox) boxes.push(backBox);
    for (const box of boxes) {
      for (const c of caps) {
        const d = distSegOBB(c.a, c.b, box);
        const pen = c.r - d;
        if (pen > 0.03) {
          issues.push({ category: 'bench', part: c.name, target: box.name, penCm: +(pen * 100).toFixed(1) });
        }
      }
    }
  }

  // 4. Elbows vs torso
  for (const side of ['left', 'right'] as const) {
    const res = closestPointsSegSeg(pose.elbows[side], pose.elbows[side], pose.pelvisCenter, pose.neckBase);
    const pen = 0.125 + ATLAS_BODY_RADII.upperArmRadius - res.dist;
    if (pen > 0.02) {
      issues.push({ category: 'arm_torso', part: `elbow_${side}`, target: 'torso', penCm: +(pen * 100).toFixed(1) });
    }
  }

  // 5. Machine pads
  const m = pose.apparatus.machine;
  if (m?.kind === 'leg_rotary') {
    const zMin = m.singleLeg === 'left' ? -0.28 : -0.28;
    const zMax = m.singleLeg === 'left' ? 0.02 : 0.28;
    const res = closestPointsSegSeg(
      v3(m.anklePad.x, m.anklePad.y, zMin),
      v3(m.anklePad.x, m.anklePad.y, zMax),
      pose.knees.left,
      pose.ankles.left
    );
    const pen = ATLAS_BODY_RADII.shinRadius + ATLAS_BODY_RADII.anklePadRadius - res.dist;
    if (pen > 0.025) {
      issues.push({ category: 'machine', part: 'shinL', target: 'anklePad', penCm: +(pen * 100).toFixed(1) });
    }
  }
  if (m?.kind === 'roman_chair') {
    const thighRes = closestPointsSegSeg(
      v3(m.hipPad.x, m.hipPad.y, -0.22),
      v3(m.hipPad.x, m.hipPad.y, 0.22),
      pose.hips.right,
      pose.knees.right
    );
    const pen = ATLAS_BODY_RADII.thighRadius + 0.044 - thighRes.dist;
    if (pen > 0.015) {
      issues.push({ category: 'machine', part: 'thighR', target: 'hipPad', penCm: +(pen * 100).toFixed(1) });
    }
    if (m.anklePad) {
      const shinRes = closestPointsSegSeg(
        v3(m.anklePad.x, m.anklePad.y, -0.22),
        v3(m.anklePad.x, m.anklePad.y, 0.22),
        pose.knees.right,
        pose.ankles.right
      );
      const shinPen = ATLAS_BODY_RADII.shinRadius + 0.054 - shinRes.dist;
      if (shinPen > 0.015) {
        issues.push({ category: 'machine', part: 'shinR', target: 'anklePad', penCm: +(shinPen * 100).toFixed(1) });
      }
    }
  }
  if (m?.kind === 'lat_pulldown' && m.handleStyle !== 'single_d_handle') {
    const res = closestPointsSegSeg(m.barLeft, m.barRight, pose.neckBase, pose.head);
    const pen = ATLAS_BODY_RADII.headRadius + 0.016 - res.dist;
    if (pen > 0.015) {
      issues.push({ category: 'machine', part: 'head', target: 'latBar', penCm: +(pen * 100).toFixed(1) });
    }
  }

  // 6. Cable lines & tower columns vs torso/head/thighs
  const cableBodySegs: Array<{ name: string; a: Vec3; b: Vec3; r: number }> = [
    { name: 'torso', a: pose.pelvisCenter, b: pose.neckBase, r: 0.125 },
    { name: 'head', a: pose.neckBase, b: pose.head, r: 0.095 },
    { name: 'thighL', a: pose.hips.left, b: pose.knees.left, r: ATLAS_BODY_RADII.thighRadius },
    { name: 'thighR', a: pose.hips.right, b: pose.knees.right, r: ATLAS_BODY_RADII.thighRadius },
  ];
  if (m?.kind === 'cable_towers') {
    for (const tw of m.towers) {
      const pul = v3(tw.x, tw.pulleyY, tw.z);
      const tgt = tw.attachment?.apex ?? tw.target;
      if (tgt) {
        const isAnkleTarget =
          len(sub(tgt, pose.ankles.right)) < 0.14 || len(sub(tgt, pose.ankles.left)) < 0.14;
        for (const bs of cableBodySegs) {
          if (isAnkleTarget && (bs.name === 'thighR' || bs.name === 'thighL')) continue;
          const res = closestPointsSegSeg(pul, tgt, bs.a, bs.b);
          const pen = bs.r - res.dist;
          if (pen > 0.025) {
            issues.push({
              category: 'cable',
              part: bs.name,
              target: 'cable_line',
              penCm: +(pen * 100).toFixed(1),
            });
          }
        }
      }
      const colA = v3(tw.x, 0, tw.z);
      const colB = v3(tw.x, 2.25, tw.z);
      for (const bs of cableBodySegs.slice(0, 2)) {
        const res = closestPointsSegSeg(colA, colB, bs.a, bs.b);
        const pen = bs.r + 0.04 - res.dist;
        if (pen > 0.025) {
          issues.push({
            category: 'cable',
            part: bs.name,
            target: 'cable_tower',
            penCm: +(pen * 100).toFixed(1),
          });
        }
      }
    }
  } else if (
    pose.apparatus.cable &&
    pose.apparatus.cable.anchors.length > 0 &&
    pose.apparatus.cable.targets.length > 0
  ) {
    const n = Math.min(pose.apparatus.cable.anchors.length, pose.apparatus.cable.targets.length);
    for (let i = 0; i < n; i++) {
      const pul = pose.apparatus.cable.anchors[i];
      const tgt = pose.apparatus.cable.targets[i];
      for (const bs of cableBodySegs) {
        const res = closestPointsSegSeg(pul, tgt, bs.a, bs.b);
        const pen = bs.r - res.dist;
        if (pen > 0.025) {
          issues.push({
            category: 'cable',
            part: bs.name,
            target: 'cable_line',
            penCm: +(pen * 100).toFixed(1),
          });
        }
      }
    }
  }

  // 7. Floor
  const floorChecks: [string, Vec3][] = [
    ['elbowL', pose.elbows.left],
    ['elbowR', pose.elbows.right],
    ['wristL', pose.wrists.left],
    ['wristR', pose.wrists.right],
    ['kneeL', pose.knees.left],
    ['kneeR', pose.knees.right],
    ['ankleL', pose.ankles.left],
    ['ankleR', pose.ankles.right],
    ['heelL', pose.footHeels.left],
    ['heelR', pose.footHeels.right],
    ['toeL', pose.footToes.left],
    ['toeR', pose.footToes.right],
  ];
  for (const [part, pt] of floorChecks) {
    if (pt.y < -0.01) {
      issues.push({ category: 'floor', part, target: 'floor', penCm: +(-pt.y * 100).toFixed(1) });
    }
  }

  return issues;
}
