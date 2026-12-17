import { type PerspectiveCamera, Vector3 } from "three";
import {
  CASE_DEPTH,
  CASE_HEIGHT,
  CASE_WIDTH,
  LID_FLAT_ANGLE,
  LID_OPEN_ANGLE,
  PULL_DISTANCE,
} from "./constants";
import { squareUp } from "./spring";

export interface Dock {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Stage = "dock" | "pull" | "present";

export interface Pose {
  px: number;
  py: number;
  pz: number;
  ry: number;
  rz: number;
  scale: number;
}

export interface HomePoses {
  dock: Pose;
  pull: Pose;
}

export interface TargetPose extends Pose {
  offsetX: number;
  offsetZ: number;
  lidAngle: number;
}

interface PoseInputs {
  home: HomePoses;
  stage: Stage;
  open: boolean;
  lifted: boolean;
  hasNote: boolean;
  spin: number;
  fit: number;
  openFit: number;
  currentRotationY: number;
}

function spreadCenter(lidAngle: number) {
  const endX = -CASE_WIDTH / 2 + CASE_WIDTH * Math.cos(lidAngle);
  const endZ = CASE_DEPTH / 2 - CASE_WIDTH * Math.sin(lidAngle);
  return {
    x: (Math.min(endX, -CASE_WIDTH / 2) + CASE_WIDTH / 2) / 2,
    z: (-CASE_DEPTH / 2 + Math.max(endZ, CASE_DEPTH / 2)) / 2,
  };
}

export function computeDockPoses(
  dock: Dock,
  camera: PerspectiveCamera,
  width: number,
  height: number,
  unitsPerPx: number
): HomePoses {
  camera.updateMatrixWorld();
  const ray = new Vector3(
    ((dock.x + dock.width / 2) / width) * 2 - 1,
    -((dock.y + dock.height / 2) / height) * 2 + 1,
    0.5
  )
    .unproject(camera)
    .sub(camera.position)
    .normalize();
  const forward = camera.getWorldDirection(new Vector3());
  const face = camera.position
    .clone()
    .addScaledVector(ray, -camera.position.dot(forward) / ray.dot(forward));
  const toCamera = camera.position.clone().sub(face).normalize();
  const scale = (dock.height * unitsPerPx) / CASE_HEIGHT;
  const center = face
    .clone()
    .addScaledVector(toCamera, (-CASE_WIDTH / 2) * scale);
  const pulled = center.clone().addScaledVector(toCamera, PULL_DISTANCE);
  const ry = Math.atan2(toCamera.z, -toCamera.x);
  const rz = -Math.asin(toCamera.y);

  return {
    dock: {
      px: center.x,
      py: center.y,
      pz: center.z,
      ry,
      rz,
      scale,
    },
    pull: {
      px: pulled.x,
      py: pulled.y,
      pz: pulled.z,
      ry,
      rz,
      scale,
    },
  };
}

export function computeTargetPose({
  home,
  stage,
  open,
  lifted,
  hasNote,
  spin,
  fit,
  openFit,
  currentRotationY,
}: PoseInputs): TargetPose {
  if (stage !== "present") {
    const away = home[stage];
    return {
      px: away.px,
      py: away.py,
      pz: away.pz,
      ry: away.ry + squareUp(currentRotationY - away.ry),
      rz: away.rz,
      scale: away.scale,
      offsetX: 0,
      offsetZ: 0,
      lidAngle: 0,
    };
  }

  if (open) {
    const facing = hasNote ? -0.12 : -0.35;
    const lidAngle = hasNote ? LID_FLAT_ANGLE : LID_OPEN_ANGLE;
    const pivot = spreadCenter(lidAngle);
    return {
      px:
        0.635 * openFit +
        openFit * (pivot.x * Math.cos(facing) + pivot.z * Math.sin(facing)),
      py: 0,
      pz: openFit * (pivot.z * Math.cos(facing) - pivot.x * Math.sin(facing)),
      ry: facing + spin,
      rz: 0,
      scale: openFit,
      offsetX: -pivot.x,
      offsetZ: -pivot.z,
      lidAngle,
    };
  }

  if (lifted) {
    return {
      px: 0,
      py: 0.03 * fit,
      pz: 0.15,
      ry: 0.1 + spin,
      rz: 0,
      scale: fit,
      offsetX: 0,
      offsetZ: 0,
      lidAngle: 0,
    };
  }

  return {
    px: 0,
    py: 0,
    pz: 0,
    ry: 0.25 + spin,
    rz: 0,
    scale: fit,
    offsetX: 0,
    offsetZ: 0,
    lidAngle: 0,
  };
}
