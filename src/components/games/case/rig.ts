import { Group, Mesh } from "three";
import {
  CASE_DEPTH,
  CASE_WIDTH,
  DISC_THICKNESS,
  DISC_Z,
  WALL_THICKNESS,
} from "./constants";
import type { CaseGeometries } from "./geometry";
import type { CaseMaterials, SharedMaterials } from "./materials";

export interface CaseRig {
  holder: Group;
  root: Group;
  lid: Group;
  discGroup: Group;
  bookletGroup: Group;
  noteGroup: Group;
  contactShadow: Mesh;
}

export function buildCaseRig(
  geometries: CaseGeometries,
  shared: SharedMaterials,
  materials: CaseMaterials
): CaseRig {
  const contactShadow = new Mesh(geometries.shadowPlane, materials.shadow);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.renderOrder = -1;

  const holder = new Group();
  holder.rotation.order = "YZX";
  const root = new Group();
  root.visible = false;
  holder.add(root);

  const basePlastic = new Mesh(geometries.basePlastic, shared.plastic);
  basePlastic.castShadow = true;
  basePlastic.receiveShadow = true;
  root.add(basePlastic);

  const trayMatte = new Mesh(geometries.trayMatte, shared.matte);
  trayMatte.receiveShadow = true;
  root.add(trayMatte);

  const backSleeve = new Mesh(geometries.sleeve, materials.back);
  backSleeve.position.set(0, 0, -CASE_DEPTH / 2 - 0.001);
  backSleeve.rotation.y = Math.PI;
  backSleeve.receiveShadow = true;
  root.add(backSleeve);

  const spineSleeve = new Mesh(geometries.spine, materials.spine);
  spineSleeve.position.set(-CASE_WIDTH / 2 - 0.001, 0, 0);
  spineSleeve.rotation.y = -Math.PI / 2;
  spineSleeve.receiveShadow = true;
  root.add(spineSleeve);

  const discGroup = new Group();
  discGroup.position.set(0, 0, DISC_Z);
  discGroup.visible = false;

  const discMetal = new Mesh(geometries.discMetal, shared.rim);
  discMetal.castShadow = true;
  const discLabel = new Mesh(geometries.discLabel, materials.label);
  discLabel.position.z = DISC_THICKNESS / 2 + 0.0002;
  discLabel.castShadow = true;
  discLabel.receiveShadow = true;

  const discClear = new Mesh(geometries.discClear, shared.clear);
  const discHubPrint = new Mesh(geometries.discHubPrint, shared.hubPrint);
  discHubPrint.position.z = DISC_THICKNESS / 2 + 0.0003;
  discGroup.add(discMetal, discLabel, discClear, discHubPrint);
  root.add(discGroup);

  const lid = new Group();
  lid.position.set(-CASE_WIDTH / 2, 0, CASE_DEPTH / 2);

  const lidPlastic = new Mesh(geometries.lidPlastic, shared.plastic);
  lidPlastic.castShadow = true;
  lidPlastic.receiveShadow = true;
  lid.add(lidPlastic);

  const frontSleeve = new Mesh(geometries.sleeve, materials.cover);
  frontSleeve.position.set(CASE_WIDTH / 2, 0, 0.001);
  frontSleeve.receiveShadow = true;
  lid.add(frontSleeve);

  const bookletGroup = new Group();
  bookletGroup.position.set(CASE_WIDTH / 2 + 0.01, 0, -WALL_THICKNESS - 0.004);
  bookletGroup.visible = false;

  const bookletBody = new Mesh(geometries.bookletBody, shared.paper);
  bookletBody.castShadow = true;
  bookletBody.receiveShadow = true;
  const bookletFront = new Mesh(
    geometries.bookletFront,
    materials.bookletFront
  );
  bookletFront.position.z = -0.0042;
  bookletFront.rotation.y = Math.PI;
  bookletFront.receiveShadow = true;
  bookletGroup.add(bookletBody, bookletFront);
  lid.add(bookletGroup);

  const noteGroup = new Group();
  noteGroup.position.set(CASE_WIDTH / 2 + 0.02, 0.02, -WALL_THICKNESS - 0.0095);
  noteGroup.rotation.set(0, Math.PI, 0.025);
  noteGroup.visible = false;

  const pageMesh = new Mesh(geometries.page, materials.page);
  pageMesh.receiveShadow = true;
  const tapesMesh = new Mesh(geometries.tapes, materials.tape);
  tapesMesh.receiveShadow = true;
  noteGroup.add(pageMesh, tapesMesh);
  lid.add(noteGroup);

  root.add(lid);

  return {
    holder,
    root,
    lid,
    discGroup,
    bookletGroup,
    noteGroup,
    contactShadow,
  };
}
