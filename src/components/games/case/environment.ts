import {
  Color,
  DirectionalLight,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
} from "three";
import { CAMERA_FOV, CAMERA_POSITION } from "./constants";

interface LightFormer {
  intensity: number;
  scale: [number, number, number];
  pos: [number, number, number];
}

const LIGHT_FORMERS: LightFormer[] = [
  { intensity: 3, scale: [8, 2.5, 1], pos: [0, 5, 1] },
  { intensity: 3.5, scale: [2.5, 7, 1], pos: [-5, 0.5, 3] },
  { intensity: 2.5, scale: [2, 7, 1], pos: [5, 0.5, 2] },
  { intensity: 0.8, scale: [7, 2, 1], pos: [0, 4.5, 4.5] },
];

const DISC_FORMERS: LightFormer[] = [
  ...LIGHT_FORMERS,
  { intensity: 6, scale: [0.15, 5, 1], pos: [-2.2, 0.8, 4.4] },
  { intensity: 2, scale: [1.6, 1.2, 1], pos: [-3.2, -1.2, 3.8] },
  { intensity: 1.1, scale: [7, 5, 1], pos: [0.5, -1.5, 5] },
];

export function createRenderer(container: HTMLElement) {
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "case-canvas";
  container.appendChild(canvas);

  return renderer;
}

export function createCamera() {
  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
  camera.position.set(...CAMERA_POSITION);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

function buildEnvironment(
  renderer: WebGLRenderer,
  formers: LightFormer[],
  background: string
) {
  const pmrem = new PMREMGenerator(renderer);
  const envScene = new Scene();
  envScene.background = new Color(background);

  const plane = new PlaneGeometry(1, 1);
  const materials: MeshBasicMaterial[] = [];

  for (const former of formers) {
    const material = new MeshBasicMaterial({
      color: new Color(former.intensity, former.intensity, former.intensity),
      side: DoubleSide,
      toneMapped: false,
    });
    materials.push(material);
    const mesh = new Mesh(plane, material);
    mesh.position.set(...former.pos);
    mesh.scale.set(...former.scale);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  }

  const renderTarget = pmrem.fromScene(envScene, 0, 0.1, 100);
  plane.dispose();
  for (const material of materials) material.dispose();
  pmrem.dispose();
  return renderTarget;
}

export function buildStudioEnvironment(renderer: WebGLRenderer) {
  return buildEnvironment(renderer, LIGHT_FORMERS, "#1c1c1c");
}

export function buildDiscEnvironment(renderer: WebGLRenderer) {
  return buildEnvironment(renderer, DISC_FORMERS, "#2e2e2e");
}

export function createKeyLight() {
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
  return light;
}
