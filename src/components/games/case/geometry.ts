import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  PlaneGeometry,
  RingGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { NOTE_PAGE } from "../notePage";
import {
  BEVEL_SIZE,
  CASE_DEPTH,
  CASE_HEIGHT,
  CASE_WIDTH,
  CORNER_RADIUS,
  DISC_HOLE_RADIUS,
  DISC_HUB_RADIUS,
  DISC_LABEL_RADIUS,
  DISC_RADIUS,
  DISC_THICKNESS,
  SLEEVE_INSET,
  TAU,
  WALL_THICKNESS,
} from "./constants";

export interface CaseGeometries {
  basePlastic: BufferGeometry;
  trayMatte: BufferGeometry;
  lidPlastic: BufferGeometry;
  sleeve: PlaneGeometry;
  spine: PlaneGeometry;
  bookletBody: BoxGeometry;
  bookletFront: PlaneGeometry;
  discMetal: BufferGeometry;
  discLabel: RingGeometry;
  discClear: BufferGeometry;
  discHubPrint: RingGeometry;
  page: PlaneGeometry;
  tapes: BufferGeometry;
  shadowPlane: PlaneGeometry;
}

function roundedRect(width: number, height: number, radius: number) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function extrudeSlab(shape: Shape, depth: number) {
  const geometry = new ExtrudeGeometry(shape, {
    depth: depth - 2 * BEVEL_SIZE,
    bevelEnabled: true,
    bevelThickness: BEVEL_SIZE,
    bevelSize: BEVEL_SIZE,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geometry.translate(0, 0, -(depth - 2 * BEVEL_SIZE) / 2);
  return geometry;
}

function mergeGeometries(
  parts: BufferGeometry[],
  includeUv = false
): BufferGeometry {
  const normalized = parts.map((geometry) => {
    const out = geometry.index ? geometry.toNonIndexed() : geometry;
    if (out !== geometry) geometry.dispose();
    return out;
  });

  let totalVerts = 0;
  for (const geometry of normalized) {
    totalVerts += geometry.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = includeUv ? new Float32Array(totalVerts * 2) : null;

  let offset3 = 0;
  let offset2 = 0;
  for (const geometry of normalized) {
    const pos = geometry.attributes.position;
    const norm = geometry.attributes.normal;
    positions.set(pos.array as Float32Array, offset3);
    normals.set(norm.array as Float32Array, offset3);
    offset3 += pos.count * 3;
    if (uvs && geometry.attributes.uv) {
      uvs.set(geometry.attributes.uv.array as Float32Array, offset2);
      offset2 += pos.count * 2;
    }
    geometry.dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute("position", new BufferAttribute(positions, 3));
  merged.setAttribute("normal", new BufferAttribute(normals, 3));
  if (uvs) merged.setAttribute("uv", new BufferAttribute(uvs, 2));
  return merged;
}

const PETALS = 12;

function spindle(floor: number) {
  const parts: BufferGeometry[] = [];
  const discBottom = floor + 0.024;

  const lip = new TorusGeometry(0.627, 0.005, 10, 128);
  lip.translate(0, 0, floor);
  parts.push(lip);

  const boss = new CylinderGeometry(0.135, 0.15, 0.024, 64);
  boss.rotateX(Math.PI / 2);
  boss.translate(0, 0, floor + 0.012);
  parts.push(boss);

  for (let i = 0; i < PETALS; i++) {
    const angle = (i / PETALS) * TAU;
    const petal = new RoundedBoxGeometry(0.056, 0.02, 0.006, 2, 0.0025);
    petal.rotateY(0.18);
    petal.translate(0.05, 0, discBottom + 0.011);
    petal.rotateZ(angle);
    const tooth = new RoundedBoxGeometry(0.01, 0.018, 0.012, 2, 0.003);
    tooth.translate(0.0765, 0, discBottom + 0.014);
    tooth.rotateZ(angle);
    parts.push(petal, tooth);
  }

  const button = new CylinderGeometry(0.028, 0.03, 0.045, 32);
  button.rotateX(Math.PI / 2);
  button.translate(0, 0, floor + 0.0225);
  const dome = new SphereGeometry(0.028, 24, 8, 0, TAU, 0, Math.PI / 2);
  dome.rotateX(Math.PI / 2);
  dome.scale(1, 1, 0.25);
  dome.translate(0, 0, floor + 0.045);
  parts.push(button, dome);

  return parts;
}

function trayRecesses(floor: number) {
  const groove = new RingGeometry(0.604, 0.618, 128);
  groove.translate(0, 0, floor + 0.0005);
  const bossTop = new RingGeometry(0.083, 0.135, 64);
  bossTop.translate(0, 0, floor + 0.0242);
  const well = new CircleGeometry(0.083, 48);
  well.translate(0, 0, floor + 0.024);
  const notches = ([-1, 1] as const).map((side) => {
    const notch = new CircleGeometry(
      0.06,
      24,
      side > 0 ? -Math.PI / 2 : Math.PI / 2,
      Math.PI
    );
    notch.translate(side * 0.6, 0, floor + 0.0007);
    return notch;
  });
  return mergeGeometries([groove, bossTop, well, ...notches]);
}

function discParts() {
  const edge = new CylinderGeometry(
    DISC_RADIUS,
    DISC_RADIUS,
    DISC_THICKNESS,
    128,
    1,
    true
  );
  edge.rotateX(Math.PI / 2);
  const bevel = new RingGeometry(DISC_LABEL_RADIUS, DISC_RADIUS, 128);
  bevel.translate(0, 0, DISC_THICKNESS / 2 - 0.0002);
  const discMetal = mergeGeometries([edge, bevel]);

  const hub = new RingGeometry(DISC_HOLE_RADIUS, DISC_HUB_RADIUS, 96);
  hub.translate(0, 0, DISC_THICKNESS / 2);
  const stack = new TorusGeometry(0.152, 0.0032, 8, 96);
  stack.translate(0, 0, DISC_THICKNESS / 2);
  const hole = new CylinderGeometry(
    DISC_HOLE_RADIUS,
    DISC_HOLE_RADIUS,
    DISC_THICKNESS,
    48,
    1,
    true
  );
  hole.rotateX(Math.PI / 2);
  const discClear = mergeGeometries([hub, stack, hole]);

  return { discMetal, discClear };
}

let cachedGeometries: CaseGeometries | null = null;

export function getCaseGeometries(): CaseGeometries {
  if (cachedGeometries) return cachedGeometries;

  const outline = () =>
    roundedRect(
      CASE_WIDTH - 2 * BEVEL_SIZE,
      CASE_HEIGHT - 2 * BEVEL_SIZE,
      CORNER_RADIUS - BEVEL_SIZE
    );
  const rimShape = outline();
  rimShape.holes.push(
    roundedRect(
      CASE_WIDTH - 2 * WALL_THICKNESS,
      CASE_HEIGHT - 2 * WALL_THICKNESS,
      CORNER_RADIUS - WALL_THICKNESS
    )
  );

  const backPanel = extrudeSlab(outline(), WALL_THICKNESS);
  backPanel.translate(0, 0, -CASE_DEPTH / 2 + WALL_THICKNESS / 2);
  const rim = extrudeSlab(rimShape, CASE_DEPTH - 2 * WALL_THICKNESS);
  const floor = -CASE_DEPTH / 2 + WALL_THICKNESS;
  const basePlastic = mergeGeometries([backPanel, rim, ...spindle(floor)]);
  const trayMatte = trayRecesses(floor);

  const frontPanel = extrudeSlab(outline(), WALL_THICKNESS);
  frontPanel.translate(CASE_WIDTH / 2, 0, -WALL_THICKNESS / 2);
  const clipTop = new BoxGeometry(0.18, 0.05, 0.018);
  clipTop.translate(
    CASE_WIDTH / 2,
    CASE_HEIGHT / 2 - 0.09,
    -WALL_THICKNESS - 0.009
  );
  const clipBot = new BoxGeometry(0.18, 0.05, 0.018);
  clipBot.translate(
    CASE_WIDTH / 2,
    -(CASE_HEIGHT / 2 - 0.09),
    -WALL_THICKNESS - 0.009
  );
  const lidPlastic = mergeGeometries([frontPanel, clipTop, clipBot]);

  const { discMetal, discClear } = discParts();

  const makeTape = (side: -1 | 1) => {
    const geometry = new PlaneGeometry(0.3, 0.09);
    geometry.rotateZ(-side * 0.7);
    geometry.translate(
      side * (NOTE_PAGE.width / 2 - 0.05),
      NOTE_PAGE.height / 2 - 0.04,
      0.0012
    );
    return geometry;
  };
  const tapes = mergeGeometries([makeTape(-1), makeTape(1)], true);

  cachedGeometries = {
    basePlastic,
    trayMatte,
    lidPlastic,
    sleeve: new PlaneGeometry(
      CASE_WIDTH - 2 * SLEEVE_INSET,
      CASE_HEIGHT - 2 * SLEEVE_INSET
    ),
    spine: new PlaneGeometry(
      CASE_DEPTH - 0.006,
      CASE_HEIGHT - 2 * CORNER_RADIUS
    ),
    bookletBody: new BoxGeometry(CASE_WIDTH - 0.15, CASE_HEIGHT - 0.16, 0.008),
    bookletFront: new PlaneGeometry(CASE_WIDTH - 0.15, CASE_HEIGHT - 0.16),
    discMetal,
    discLabel: new RingGeometry(DISC_HUB_RADIUS, DISC_LABEL_RADIUS, 192, 1),
    discClear,
    discHubPrint: new RingGeometry(DISC_HOLE_RADIUS, DISC_HUB_RADIUS, 96),
    page: new PlaneGeometry(NOTE_PAGE.width, NOTE_PAGE.height),
    tapes,
    shadowPlane: new PlaneGeometry(1, 1),
  };

  return cachedGeometries;
}
