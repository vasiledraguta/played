import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  RGBAFormat,
  RingGeometry,
  Scene,
  Shape,
  type Texture,
  TorusGeometry,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { ShelfGame } from "@/lib/games";
import type { BackDetails } from "./backDetails";
import {
  backTexture,
  contactShadowTexture,
  coverTexture,
  disposeTexture,
  filmNormal,
  labelTexture,
  noteTexture,
  spineTexture,
  tapeTexture,
} from "./caseArt";
import { NOTE_PAGE } from "./notePage";

export interface Dock {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Stage = "dock" | "pull" | "present";

const W = 1.36;
const H = 1.9;
const D = 0.14;
const T = 0.016;
const CORNER = 0.02;
const BEVEL = 0.004;
const INSET = 0.022;
const LID_OPEN = -2.44;
const LID_FLAT = -2.98;
const DISC_Z = -D / 2 + T + 0.03;
const PULL = 0.5;
const CAM_POS: [number, number, number] = [0, 0.75, 5.6];
const CAM_DIST = Math.hypot(...CAM_POS);
const CAM_FOV = 28;
const TAN_HALF_FOV = Math.tan((CAM_FOV * Math.PI) / 360);

export const TAU = Math.PI * 2;

export function squareUp(angle: number) {
  return Math.round(angle / TAU) * TAU;
}

type Pose = {
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
};

// Critically-damped spring (Game Programming Gems 4 Ch 1.10, matches maath/easing)
interface SpringChannel {
  v: number;
}

function expApprox(x: number) {
  return 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
}

function dampValue(
  current: number,
  target: number,
  smoothTime: number,
  dt: number,
  ch: SpringChannel,
  eps = 0.001
): [number, boolean] {
  if (smoothTime <= 0) {
    ch.v = 0;
    return [target, false];
  }
  const diff = current - target;
  if (Math.abs(diff) <= eps && Math.abs(ch.v) <= eps) {
    ch.v = 0;
    return [target, false];
  }
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * dt;
  const e = expApprox(x);
  const temp = (ch.v + omega * diff) * dt;
  ch.v = (ch.v - omega * temp) * e;
  let next = target + (diff + temp) * e;
  if (target - current > 0 === next > target) {
    next = target;
    ch.v = 0;
  }
  return [next, Math.abs(next - target) > eps || Math.abs(ch.v) > eps];
}

function shortestDeltaAngle(current: number, target: number) {
  let num = (target - current) % TAU;
  if (num > Math.PI) num -= TAU;
  if (num < -Math.PI) num += TAU;
  return num;
}

function rounded(w: number, h: number, r: number) {
  const x = -w / 2;
  const y = -h / 2;
  const shape = new Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function slab(shape: Shape, depth: number) {
  const g = new ExtrudeGeometry(shape, {
    depth: depth - 2 * BEVEL,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 3,
    curveSegments: 8,
  });
  g.translate(0, 0, -(depth - 2 * BEVEL) / 2);
  return g;
}

function mergeGeometries(
  parts: BufferGeometry[],
  includeUv = false
): BufferGeometry {
  const normalized = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    if (out !== g) g.dispose();
    return out;
  });

  let totalVerts = 0;
  for (const g of normalized) {
    totalVerts += g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = includeUv ? new Float32Array(totalVerts * 2) : null;

  let offset3 = 0;
  let offset2 = 0;
  for (const g of normalized) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    positions.set(pos.array as Float32Array, offset3);
    normals.set(norm.array as Float32Array, offset3);
    offset3 += pos.count * 3;
    if (uvs && g.attributes.uv) {
      uvs.set(g.attributes.uv.array as Float32Array, offset2);
      offset2 += pos.count * 2;
    }
    g.dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute("position", new BufferAttribute(positions, 3));
  merged.setAttribute("normal", new BufferAttribute(normals, 3));
  if (uvs) merged.setAttribute("uv", new BufferAttribute(uvs, 2));
  return merged;
}

interface SharedAssets {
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
  white1x1: DataTexture;
  plasticMat: MeshPhysicalMaterial;
  clearMat: MeshPhysicalMaterial;
  rimMat: MeshStandardMaterial;
  mirrorMat: MeshStandardMaterial;
  paperMat: MeshStandardMaterial;
}

let shared: SharedAssets | null = null;

function getShared(): SharedAssets {
  if (shared) return shared;

  const outline = () => rounded(W - 2 * BEVEL, H - 2 * BEVEL, CORNER - BEVEL);
  const rimShape = outline();
  rimShape.holes.push(rounded(W - 2 * T, H - 2 * T, CORNER - T));

  // Merge 5 static base plastic parts into 1 draw call
  const backPanel = slab(outline(), T);
  backPanel.translate(0, 0, -D / 2 + T / 2);
  const rim = slab(rimShape, D - 2 * T);
  const trayLip = new TorusGeometry(0.625, 0.007, 8, 64);
  trayLip.translate(0, 0, -D / 2 + T);
  const hub = new CylinderGeometry(0.068, 0.074, 0.034, 24);
  hub.rotateX(Math.PI / 2);
  hub.translate(0, 0, -D / 2 + T + 0.017);
  const hubCap = new CylinderGeometry(0.03, 0.03, 0.05, 16);
  hubCap.rotateX(Math.PI / 2);
  hubCap.translate(0, 0, -D / 2 + T + 0.025);
  const basePlastic = mergeGeometries([backPanel, rim, trayLip, hub, hubCap]);

  // Merge 3 static lid plastic parts (front panel + 2 clips) into 1 draw call
  const frontPanel = slab(outline(), T);
  frontPanel.translate(W / 2, 0, -T / 2);
  const clipTop = new BoxGeometry(0.18, 0.05, 0.018);
  clipTop.translate(W / 2, H / 2 - 0.09, -T - 0.009);
  const clipBot = new BoxGeometry(0.18, 0.05, 0.018);
  clipBot.translate(W / 2, -(H / 2 - 0.09), -T - 0.009);
  const lidPlastic = mergeGeometries([frontPanel, clipTop, clipBot]);

  // Merge disc outer metallic edge + rim into 1 draw call
  const discEdge = new CylinderGeometry(0.6, 0.6, 0.012, 64, 1, true);
  discEdge.rotateX(Math.PI / 2);
  const discRim = new RingGeometry(0.58, 0.6, 64);
  discRim.translate(0, 0, 0.006);
  const discMetal = mergeGeometries([discEdge, discRim]);

  // Merge 2 clear disc hub parts into 1 draw call
  const discHub = new RingGeometry(0.075, 0.17, 48);
  discHub.translate(0, 0, 0.006);
  const stackRing = new TorusGeometry(0.182, 0.004, 6, 48);
  stackRing.translate(0, 0, 0.006);
  const discClear = mergeGeometries([discHub, stackRing]);

  // Merge 2 note tapes into 1 draw call (preserving UVs)
  const makeTape = (side: -1 | 1) => {
    const g = new PlaneGeometry(0.3, 0.09);
    g.rotateZ(-side * 0.7);
    g.translate(
      side * (NOTE_PAGE.width / 2 - 0.05),
      NOTE_PAGE.height / 2 - 0.04,
      0.0012
    );
    return g;
  };
  const tapes = mergeGeometries([makeTape(-1), makeTape(1)], true);

  // 1x1 white placeholder texture so backMat/labelMat always share the mapped shader program
  const white1x1 = new DataTexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    RGBAFormat,
    UnsignedByteType
  );
  white1x1.needsUpdate = true;

  shared = {
    basePlastic,
    lidPlastic,
    sleeve: new PlaneGeometry(W - 2 * INSET, H - 2 * INSET),
    spine: new PlaneGeometry(D - 0.006, H - 2 * CORNER),
    bookletBody: new BoxGeometry(W - 0.15, H - 0.16, 0.008),
    bookletFront: new PlaneGeometry(W - 0.15, H - 0.16),
    discMetal,
    discLabel: new RingGeometry(0.19, 0.58, 64, 1),
    discMirror: new RingGeometry(0.17, 0.19, 48),
    discClear,
    page: new PlaneGeometry(NOTE_PAGE.width, NOTE_PAGE.height),
    tapes,
    shadowPlane: new PlaneGeometry(1, 1),
    white1x1,
    plasticMat: new MeshPhysicalMaterial({
      color: "#0b0b0c",
      roughness: 0.34,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
    }),
    clearMat: new MeshPhysicalMaterial({
      color: "#dfe7ec",
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      clearcoat: 1,
      depthWrite: false,
    }),
    rimMat: new MeshStandardMaterial({
      color: "#cfd3d9",
      metalness: 1,
      roughness: 0.2,
    }),
    mirrorMat: new MeshStandardMaterial({
      color: "#cfd3d9",
      metalness: 1,
      roughness: 0.1,
    }),
    paperMat: new MeshStandardMaterial({ color: "#ecebe6", roughness: 0.8 }),
  };

  return shared;
}

function buildStudioEnvironment(renderer: WebGLRenderer) {
  const pmrem = new PMREMGenerator(renderer);
  const envScene = new Scene();
  envScene.background = new Color("#1c1c1c");

  const plane = new PlaneGeometry(1, 1);
  const mats: MeshBasicMaterial[] = [];
  const formers: {
    intensity: number;
    scale: [number, number, number];
    pos: [number, number, number];
  }[] = [
    { intensity: 3, scale: [8, 2.5, 1], pos: [0, 5, 1] },
    { intensity: 3.5, scale: [2.5, 7, 1], pos: [-5, 0.5, 3] },
    { intensity: 2.5, scale: [2, 7, 1], pos: [5, 0.5, 2] },
    { intensity: 0.8, scale: [7, 2, 1], pos: [0, 4.5, 4.5] },
  ];

  for (const f of formers) {
    const mat = new MeshBasicMaterial({
      color: new Color(f.intensity, f.intensity, f.intensity),
      side: DoubleSide,
      toneMapped: false,
    });
    mats.push(mat);
    const mesh = new Mesh(plane, mat);
    mesh.position.set(...f.pos);
    mesh.scale.set(...f.scale);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  }

  const rt = pmrem.fromScene(envScene, 0, 0.1, 100);
  plane.dispose();
  for (const m of mats) m.dispose();
  pmrem.dispose();
  return rt;
}

const filmScale = new Vector2(0.1, 0.1);

function createFilmMaterial(placeholder: Texture) {
  return new MeshPhysicalMaterial({
    map: placeholder,
    roughness: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    clearcoatNormalMap: filmNormal(),
    clearcoatNormalScale: filmScale,
  });
}

// Reusable scratch vectors for dockPoses (zero per-call allocation)
const _ray = new Vector3();
const _forward = new Vector3();
const _face = new Vector3();
const _toCamera = new Vector3();
const _center = new Vector3();
const _pulled = new Vector3();

function computeDockPoses(
  dock: Dock,
  camera: PerspectiveCamera,
  width: number,
  height: number,
  unitsPerPx: number
): { dock: Pose; pull: Pose } {
  _ray
    .set(
      ((dock.x + dock.width / 2) / width) * 2 - 1,
      -((dock.y + dock.height / 2) / height) * 2 + 1,
      0.5
    )
    .unproject(camera)
    .sub(camera.position)
    .normalize();
  camera.getWorldDirection(_forward);
  _face
    .copy(camera.position)
    .addScaledVector(_ray, -camera.position.dot(_forward) / _ray.dot(_forward));
  _toCamera.copy(camera.position).sub(_face).normalize();
  const scale = (dock.height * unitsPerPx) / H;
  _center.copy(_face).addScaledVector(_toCamera, (-W / 2) * scale);
  _pulled.copy(_center).addScaledVector(_toCamera, PULL);
  const ry = Math.atan2(_toCamera.z, -_toCamera.x);
  const rz = -Math.asin(_toCamera.y);

  return {
    dock: {
      px: _center.x,
      py: _center.y,
      pz: _center.z,
      rx: 0,
      ry,
      rz,
      scale,
    },
    pull: {
      px: _pulled.x,
      py: _pulled.y,
      pz: _pulled.z,
      rx: 0,
      ry,
      rz,
      scale,
    },
  };
}

export class CaseScene {
  readonly canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene: Scene;
  private camera: PerspectiveCamera;
  private root: Group;
  private lid: Group;
  private discGroup: Group;
  private bookletGroup: Group;
  private noteGroup: Group;
  private contactShadow: Mesh;
  private shadowMat: MeshBasicMaterial;
  private white1x1: DataTexture;
  private raycaster = new Raycaster();
  private ndc = new Vector2();

  // Persistent per-case dynamic materials (reused across games -> 0 shader recompilation)
  private coverMat: MeshPhysicalMaterial;
  private backMat: MeshPhysicalMaterial;
  private spineMat: MeshPhysicalMaterial;
  private labelMat: MeshPhysicalMaterial;
  private bookletFrontMat: MeshStandardMaterial;
  private pageMat: MeshStandardMaterial;
  private tapeMat: MeshStandardMaterial;

  // Active textures for deterministic disposal
  private coverTex: Texture | null = null;
  private backTex: Texture | null = null;
  private spineTex: Texture | null = null;
  private labelTex: Texture | null = null;
  private pageTex: Texture | null = null;
  private tapeTex: Texture | null = null;

  // On-demand label builder (only built when user opens lid)
  private pendingLabel: (() => void) | null = null;

  // Layout & animation state
  private width = 1;
  private height = 1;
  private fit = 1;
  private openFit = 0.85;
  private floor = -H / 2;
  private home: { dock: Pose; pull: Pose } | null = null;

  private active = false;
  private open = false;
  private lifted = false;
  private hasNote = false;
  private stage: Stage = "dock";
  private spin = 0;
  private reducedMotion = false;
  private settled = false;
  private onDocked: (() => void) | null = null;

  // Spring velocity state (zero allocations in frame loop)
  private vPx: SpringChannel = { v: 0 };
  private vPy: SpringChannel = { v: 0 };
  private vPz: SpringChannel = { v: 0 };
  private vRx: SpringChannel = { v: 0 };
  private vRy: SpringChannel = { v: 0 };
  private vRz: SpringChannel = { v: 0 };
  private vScale: SpringChannel = { v: 0 };
  private vLid: SpringChannel = { v: 0 };

  private raf = 0;
  private lastTs = 0;

  constructor(container: HTMLElement) {
    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.display = "block";
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
    container.appendChild(this.canvas);

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(CAM_FOV, 1, 0.1, 100);
    this.camera.position.set(...CAM_POS);
    this.camera.lookAt(0, 0, 0);

    // Studio environment (baked once)
    const envRT = buildStudioEnvironment(this.renderer);
    this.scene.environment = envRT.texture;

    // Studio key directional light (1024x1024 shadow map: 4x less shadow VRAM/fillrate)
    const light = new DirectionalLight(0xffffff, 1.8);
    light.position.set(2, 4, 5);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.02;
    light.shadow.camera.left = -1.6;
    light.shadow.camera.right = 1.6;
    light.shadow.camera.top = 1.6;
    light.shadow.camera.bottom = -1.6;
    light.shadow.camera.near = 1;
    light.shadow.camera.far = 15;
    this.scene.add(light);

    const assets = getShared();
    this.white1x1 = assets.white1x1;

    // Soft dynamic floor contact shadow (1 draw call, 0 extra FBOs)
    this.shadowMat = new MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.contactShadow = new Mesh(assets.shadowPlane, this.shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.renderOrder = -1;
    this.scene.add(this.contactShadow);

    // Persistent dynamic materials — all Film materials share 1 compiled shader program
    this.coverMat = createFilmMaterial(this.white1x1);
    this.backMat = createFilmMaterial(this.white1x1);
    this.spineMat = createFilmMaterial(this.white1x1);
    this.labelMat = new MeshPhysicalMaterial({
      map: this.white1x1,
      roughness: 0.6,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
    });
    this.bookletFrontMat = new MeshStandardMaterial({
      map: this.white1x1,
      roughness: 0.45,
    });
    this.pageMat = new MeshStandardMaterial({
      alphaTest: 0.5,
      roughness: 0.92,
    });
    this.tapeMat = new MeshStandardMaterial({
      transparent: true,
      depthWrite: false,
      roughness: 0.35,
    });

    // Build persistent case hierarchy
    this.root = new Group();
    this.root.rotation.order = "YZX";
    this.root.visible = false;

    const basePlastic = new Mesh(assets.basePlastic, assets.plasticMat);
    basePlastic.castShadow = true;
    basePlastic.receiveShadow = true;
    this.root.add(basePlastic);

    const backSleeve = new Mesh(assets.sleeve, this.backMat);
    backSleeve.position.set(0, 0, -D / 2 - 0.001);
    backSleeve.rotation.y = Math.PI;
    backSleeve.receiveShadow = true;
    this.root.add(backSleeve);

    const spineSleeve = new Mesh(assets.spine, this.spineMat);
    spineSleeve.position.set(-W / 2 - 0.001, 0, 0);
    spineSleeve.rotation.y = -Math.PI / 2;
    spineSleeve.receiveShadow = true;
    this.root.add(spineSleeve);

    // Disc assembly (hidden while case is closed -> 0 interior draw calls & 0 interior shader compiles on cold open)
    this.discGroup = new Group();
    this.discGroup.position.set(0, 0, DISC_Z);
    this.discGroup.visible = false;

    const discMetal = new Mesh(assets.discMetal, assets.rimMat);
    const discLabel = new Mesh(assets.discLabel, this.labelMat);
    discLabel.position.z = 0.0065;
    discLabel.receiveShadow = true;

    const discMirror = new Mesh(assets.discMirror, assets.mirrorMat);
    discMirror.position.z = 0.006;

    const discClear = new Mesh(assets.discClear, assets.clearMat);

    this.discGroup.add(discMetal, discLabel, discMirror, discClear);
    this.root.add(this.discGroup);

    // Lid assembly
    this.lid = new Group();
    this.lid.position.set(-W / 2, 0, D / 2);

    const lidPlastic = new Mesh(assets.lidPlastic, assets.plasticMat);
    lidPlastic.castShadow = true;
    lidPlastic.receiveShadow = true;
    this.lid.add(lidPlastic);

    const frontSleeve = new Mesh(assets.sleeve, this.coverMat);
    frontSleeve.position.set(W / 2, 0, 0.001);
    frontSleeve.receiveShadow = true;
    this.lid.add(frontSleeve);

    // Booklet assembly: 1 paper box + 1 cover plane = 3 draw calls instead of 12 (hidden while closed)
    this.bookletGroup = new Group();
    this.bookletGroup.position.set(W / 2 + 0.01, 0, -T - 0.004);
    this.bookletGroup.visible = false;

    const bookletBody = new Mesh(assets.bookletBody, assets.paperMat);
    bookletBody.castShadow = true;
    bookletBody.receiveShadow = true;
    const bookletFront = new Mesh(assets.bookletFront, this.bookletFrontMat);
    bookletFront.position.z = -0.0042;
    bookletFront.rotation.y = Math.PI;
    bookletFront.receiveShadow = true;
    this.bookletGroup.add(bookletBody, bookletFront);
    this.lid.add(this.bookletGroup);

    // Note assembly (hidden unless game has a note and lid is open)
    this.noteGroup = new Group();
    this.noteGroup.position.set(W / 2 + 0.02, 0.02, -T - 0.0095);
    this.noteGroup.rotation.set(0, Math.PI, 0.025);
    this.noteGroup.visible = false;

    const pageMesh = new Mesh(assets.page, this.pageMat);
    pageMesh.receiveShadow = true;
    const tapesMesh = new Mesh(assets.tapes, this.tapeMat);
    tapesMesh.receiveShadow = true;
    this.noteGroup.add(pageMesh, tapesMesh);
    this.lid.add(this.noteGroup);

    this.root.add(this.lid);
    this.scene.add(this.root);

    this.resize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
  }

  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    this.width = width;
    this.height = height;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);

    const vHeight = 2 * TAN_HALF_FOV * CAM_DIST;
    const vWidth = vHeight * aspect;
    this.fit = Math.min((0.62 * vHeight) / H, (0.72 * vWidth) / W);
    this.openFit = Math.min(this.fit * 0.85, (0.9 * vWidth) / 2.6);
    this.floor = (-H / 2) * this.fit;
    this.contactShadow.position.y = this.floor - 0.02;

    if (this.active) this.invalidate();
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced;
  }

  showCase(
    game: ShelfGame,
    img: HTMLImageElement,
    sprites: HTMLImageElement[],
    dock: Dock | undefined,
    onDocked: () => void
  ) {
    this.pendingLabel = null;
    this.disposeCaseTextures();

    // Generate ONLY cover (zero-copy) + spine before frame 1 for instant open
    this.coverTex = coverTexture(img, game.fit);
    this.spineTex = spineTexture(sprites, game);

    this.coverMat.map = this.coverTex;
    this.bookletFrontMat.map = this.coverTex;
    this.spineMat.map = this.spineTex;

    // Keep white1x1 mapped + tint with game.color until backDetails resolves (zero shader recompile!)
    this.backMat.map = this.white1x1;
    this.backMat.color.set(game.color);

    // Defer disc label generation strictly until user opens the lid
    this.labelMat.map = this.white1x1;
    this.labelMat.color.set("#1a1a1a");
    this.pendingLabel = () => {
      if (!this.active) return;
      this.labelTex = labelTexture(img, game);
      this.labelMat.map = this.labelTex;
      this.labelMat.color.set("#ffffff");
    };

    this.discGroup.visible = false;
    this.bookletGroup.visible = false;
    this.noteGroup.visible = false;
    this.hasNote = false;

    const vHeight = 2 * TAN_HALF_FOV * CAM_DIST;
    const unitsPerPx = vHeight / this.height;
    this.home = dock
      ? computeDockPoses(dock, this.camera, this.width, this.height, unitsPerPx)
      : null;

    this.active = true;
    this.open = false;
    this.lifted = false;
    this.stage = "dock";
    this.spin = 0;
    this.settled = false;
    this.onDocked = onDocked;
    this.resetVelocities();

    if (this.home) {
      const d = this.home.dock;
      this.root.position.set(d.px, d.py, d.pz);
      this.root.rotation.set(d.rx, d.ry, d.rz);
      this.root.scale.setScalar(d.scale);
    } else {
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0.25, 0);
      this.root.scale.setScalar(this.fit);
    }
    this.lid.rotation.y = 0;
    this.root.visible = true;

    // Render frame 1 synchronously so the case is visible immediately when dialog reveals
    this.updateContactShadow();
    this.renderer.render(this.scene, this.camera);
    this.invalidate();
  }

  setBack(img: HTMLImageElement, game: ShelfGame, details: BackDetails) {
    if (!this.active) return;
    disposeTexture(this.backTex);
    this.backTex = backTexture(img, game, details);
    this.backMat.map = this.backTex;
    this.backMat.color.set("#ffffff");
    this.invalidate();
  }

  setNote(seed: string, text: string | undefined) {
    if (!this.active) return;
    disposeTexture(this.pageTex);
    disposeTexture(this.tapeTex);
    this.pageTex = null;
    this.tapeTex = null;

    if (!text) {
      this.hasNote = false;
      this.noteGroup.visible = false;
      this.pageMat.map = null;
      this.tapeMat.map = null;
      this.invalidate();
      return;
    }

    this.hasNote = true;
    this.pageTex = noteTexture(text, seed);
    this.tapeTex = tapeTexture(seed);
    this.pageMat.map = this.pageTex;
    this.pageMat.needsUpdate = true;
    this.tapeMat.map = this.tapeTex;
    this.tapeMat.needsUpdate = true;
    this.noteGroup.visible = Math.abs(this.lid.rotation.y) > 0.01;
    this.invalidate();
  }

  setStage(stage: Stage) {
    this.stage = stage;
    this.settled = false;
    this.invalidate();
  }

  setOpen(open: boolean) {
    if (open) this.ensureLabel();
    this.open = open;
    this.settled = false;
    this.invalidate();
  }

  setLifted(lifted: boolean) {
    if (this.lifted === lifted) return;
    this.lifted = lifted;
    this.invalidate();
  }

  setSpin(radians: number) {
    this.spin = radians;
    this.invalidate();
  }

  getSpin() {
    return this.spin;
  }

  hideCase() {
    this.pendingLabel = null;
    this.active = false;
    this.root.visible = false;
    this.discGroup.visible = false;
    this.bookletGroup.visible = false;
    this.noteGroup.visible = false;
    this.shadowMat.opacity = 0;
    this.cancelLoop();
    this.disposeCaseTextures();
    this.renderer.clear();
  }

  hitTest(clientX: number, clientY: number): boolean {
    if (!this.active || !this.root.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.intersectObject(this.root, true).length > 0;
  }

  invalidate() {
    if (!this.active || this.raf) return;
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private ensureLabel() {
    if (!this.pendingLabel) return;
    const build = this.pendingLabel;
    this.pendingLabel = null;
    build();
  }

  private resetVelocities() {
    this.vPx.v = 0;
    this.vPy.v = 0;
    this.vPz.v = 0;
    this.vRx.v = 0;
    this.vRy.v = 0;
    this.vRz.v = 0;
    this.vScale.v = 0;
    this.vLid.v = 0;
  }

  private cancelLoop() {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private disposeCaseTextures() {
    this.coverMat.map = this.white1x1;
    this.bookletFrontMat.map = this.white1x1;
    this.backMat.map = this.white1x1;
    this.spineMat.map = this.white1x1;
    this.labelMat.map = this.white1x1;
    this.pageMat.map = null;
    this.tapeMat.map = null;

    disposeTexture(this.coverTex);
    disposeTexture(this.backTex);
    disposeTexture(this.spineTex);
    disposeTexture(this.labelTex);
    disposeTexture(this.pageTex);
    disposeTexture(this.tapeTex);

    this.coverTex = null;
    this.backTex = null;
    this.spineTex = null;
    this.labelTex = null;
    this.pageTex = null;
    this.tapeTex = null;
  }

  private updateContactShadow() {
    const away = this.home && this.stage !== "present";
    if (away) {
      this.shadowMat.opacity = 0;
      return;
    }
    const openFactor = Math.min(1, Math.abs(this.lid.rotation.y) / 2.44);
    const s = this.root.scale.x;
    const liftFade = Math.max(0, 1 - Math.max(0, this.root.position.y) * 2.5);
    this.contactShadow.position.x =
      this.root.position.x - openFactor * 0.55 * s;
    this.contactShadow.position.z = this.root.position.z;
    this.contactShadow.scale.set((2.1 + openFactor * 1.45) * s, 1.35 * s, 1);
    this.shadowMat.opacity = 0.42 * liftFade;
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (!this.active) return;

    const dt = Math.min(Math.max((now - this.lastTs) / 1000, 0.001), 1 / 30);
    this.lastTs = now;
    const time = this.reducedMotion ? 0 : 0.18;

    const away =
      this.home && this.stage !== "present" ? this.home[this.stage] : null;

    let tx: number;
    let ty: number;
    let tz: number;
    let trx: number;
    let tryY: number;
    let trz: number;
    let tScale: number;

    if (away) {
      tx = away.px;
      ty = away.py;
      tz = away.pz;
      trx = away.rx;
      tryY = away.ry + squareUp(this.root.rotation.y - away.ry);
      trz = away.rz;
      tScale = away.scale;
    } else if (this.open) {
      tx = 0.635 * this.openFit;
      ty = 0;
      tz = 0;
      trx = 0;
      tryY = (this.hasNote ? -0.12 : -0.35) + this.spin;
      trz = 0;
      tScale = this.openFit;
    } else if (this.lifted) {
      tx = 0;
      ty = 0.03 * this.fit;
      tz = 0.15;
      trx = 0;
      tryY = 0.1 + this.spin;
      trz = 0;
      tScale = this.fit;
    } else {
      tx = 0;
      ty = 0;
      tz = 0;
      trx = 0;
      tryY = 0.25 + this.spin;
      trz = 0;
      tScale = this.fit;
    }

    const r = this.root.rotation;
    const p = this.root.position;
    let moving = false;

    let v: number;
    let m: boolean;

    [v, m] = dampValue(p.x, tx, time, dt, this.vPx);
    p.x = v;
    if (m) moving = true;

    [v, m] = dampValue(p.y, ty, time, dt, this.vPy);
    p.y = v;
    if (m) moving = true;

    [v, m] = dampValue(p.z, tz, time, dt, this.vPz);
    p.z = v;
    if (m) moving = true;

    [v, m] = dampValue(
      r.x,
      r.x + shortestDeltaAngle(r.x, trx),
      time,
      dt,
      this.vRx
    );
    r.x = v;
    if (m) moving = true;

    [v, m] = dampValue(r.y, tryY, time, dt, this.vRy);
    r.y = v;
    if (m) moving = true;

    [v, m] = dampValue(
      r.z,
      r.z + shortestDeltaAngle(r.z, trz),
      time,
      dt,
      this.vRz
    );
    r.z = v;
    if (m) moving = true;

    [v, m] = dampValue(this.root.scale.x, tScale, time, dt, this.vScale);
    this.root.scale.setScalar(v);
    if (m) moving = true;

    const lidTarget =
      this.open && !away ? (this.hasNote ? LID_FLAT : LID_OPEN) : 0;
    [v, m] = dampValue(this.lid.rotation.y, lidTarget, time, dt, this.vLid);
    this.lid.rotation.y = v;
    if (m) moving = true;

    // Cull interior disc/booklet/note meshes completely when lid is closed
    const interiorVisible = Math.abs(v) > 0.01;
    this.discGroup.visible = interiorVisible;
    this.bookletGroup.visible = interiorVisible;
    this.noteGroup.visible = interiorVisible && this.hasNote;

    this.updateContactShadow();
    this.renderer.render(this.scene, this.camera);

    if (moving) {
      this.raf = requestAnimationFrame(this.tick);
    } else if (this.stage === "dock" && !this.settled) {
      this.settled = true;
      this.onDocked?.();
    }
  };
}
