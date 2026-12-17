import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  PlaneGeometry,
  RingGeometry,
  Shape,
  TorusGeometry,
} from "three";
import { NOTE_PAGE } from "../notePage";
import {
  BEVEL_SIZE,
  CASE_DEPTH,
  CASE_HEIGHT,
  CASE_WIDTH,
  CORNER_RADIUS,
  SLEEVE_INSET,
  WALL_THICKNESS,
} from "./constants";

export interface CaseGeometries {
  basePlastic: BufferGeometry;
  lidPlastic: BufferGeometry;
  sleeve: PlaneGeometry;
  spine: PlaneGeometry;
  bookletBody: BoxGeometry;
  bookletFront: PlaneGeometry;
  discMetal: BufferGeometry;
  discLabel: RingGeometry;
  discMirror: RingGeometry;
  discClear: BufferGeometry;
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
  const trayLip = new TorusGeometry(0.625, 0.007, 8, 64);
  trayLip.translate(0, 0, -CASE_DEPTH / 2 + WALL_THICKNESS);
  const hub = new CylinderGeometry(0.068, 0.074, 0.034, 24);
  hub.rotateX(Math.PI / 2);
  hub.translate(0, 0, -CASE_DEPTH / 2 + WALL_THICKNESS + 0.017);
  const hubCap = new CylinderGeometry(0.03, 0.03, 0.05, 16);
  hubCap.rotateX(Math.PI / 2);
  hubCap.translate(0, 0, -CASE_DEPTH / 2 + WALL_THICKNESS + 0.025);
  const basePlastic = mergeGeometries([backPanel, rim, trayLip, hub, hubCap]);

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

  const discEdge = new CylinderGeometry(0.6, 0.6, 0.012, 64, 1, true);
  discEdge.rotateX(Math.PI / 2);
  const discRim = new RingGeometry(0.58, 0.6, 64);
  discRim.translate(0, 0, 0.006);
  const discMetal = mergeGeometries([discEdge, discRim]);

  const discHub = new RingGeometry(0.075, 0.17, 48);
  discHub.translate(0, 0, 0.006);
  const stackRing = new TorusGeometry(0.182, 0.004, 6, 48);
  stackRing.translate(0, 0, 0.006);
  const discClear = mergeGeometries([discHub, stackRing]);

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
    discLabel: new RingGeometry(0.19, 0.58, 64, 1),
    discMirror: new RingGeometry(0.17, 0.19, 48),
    discClear,
    page: new PlaneGeometry(NOTE_PAGE.width, NOTE_PAGE.height),
    tapes,
    shadowPlane: new PlaneGeometry(1, 1),
  };

  return cachedGeometries;
}
