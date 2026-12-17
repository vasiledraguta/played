import type { MeshBasicMaterial } from "three";
import { LID_OPEN_ANGLE } from "./constants";
import type { Pose, TargetPose } from "./poses";
import type { CaseRig } from "./rig";
import { type CaseSprings, dampValue } from "./spring";

export function snapRigToPose(rig: CaseRig, pose: Pose) {
  rig.holder.position.set(pose.px, pose.py, pose.pz);
  rig.holder.rotation.set(0, pose.ry, pose.rz);
  rig.holder.scale.setScalar(pose.scale);
  rig.lid.rotation.y = 0;
  rig.root.position.set(0, 0, 0);
}

export function stepCaseRig(
  rig: CaseRig,
  springs: CaseSprings,
  target: TargetPose,
  smoothTime: number,
  dt: number,
  hasNote: boolean
): boolean {
  const position = rig.holder.position;
  const rotation = rig.holder.rotation;
  const offset = rig.root.position;
  const values = [
    position.x,
    position.y,
    position.z,
    rotation.y,
    rotation.z,
    rig.holder.scale.x,
    offset.x,
    offset.z,
    rig.lid.rotation.y,
  ];
  const targets = [
    target.px,
    target.py,
    target.pz,
    target.ry,
    target.rz,
    target.scale,
    target.offsetX,
    target.offsetZ,
    target.lidAngle,
  ];
  let moving = false;

  for (let i = 0; i < values.length; i++) {
    const [next, active] = dampValue(
      values[i],
      targets[i],
      smoothTime,
      dt,
      springs,
      i
    );
    values[i] = next;
    if (active) moving = true;
  }

  position.set(values[0], values[1], values[2]);
  rotation.y = values[3];
  rotation.z = values[4];
  rig.holder.scale.setScalar(values[5]);
  offset.x = values[6];
  offset.z = values[7];
  rig.lid.rotation.y = values[8];

  const interiorVisible = Math.abs(values[8]) > 0.01;
  rig.discGroup.visible = interiorVisible;
  rig.bookletGroup.visible = interiorVisible;
  rig.noteGroup.visible = interiorVisible && hasNote;

  return moving;
}

export function updateContactShadow(
  rig: CaseRig,
  shadowMaterial: MeshBasicMaterial,
  away: boolean
) {
  if (away) {
    shadowMaterial.opacity = 0;
    return;
  }
  const openFactor = Math.min(
    1,
    Math.abs(rig.lid.rotation.y) / Math.abs(LID_OPEN_ANGLE)
  );
  const holder = rig.holder;
  const scale = holder.scale.x;
  const ry = holder.rotation.y;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const localX = rig.root.position.x - openFactor * 0.55;
  const localZ = rig.root.position.z;
  const liftFade = Math.max(0, 1 - Math.max(0, holder.position.y) * 2.5);
  rig.contactShadow.position.x =
    holder.position.x + scale * (localX * cos + localZ * sin);
  rig.contactShadow.position.z =
    holder.position.z + scale * (localZ * cos - localX * sin);
  rig.contactShadow.rotation.z = ry;
  rig.contactShadow.scale.set(
    (2.1 + openFactor * 1.45) * scale,
    1.35 * scale,
    1
  );
  shadowMaterial.opacity = 0.42 * liftFade;
}
