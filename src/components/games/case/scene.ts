import { Raycaster, Scene, Vector2 } from "three";
import type { ShelfGame } from "@/lib/games";
import type { BackDetails } from "../backDetails";
import { backTexture } from "./art/back";
import { coverTexture } from "./art/cover";
import { loadImage } from "../images";
import { labelTextures } from "./art/label";
import { noteTexture, tapeTexture } from "./art/note";
import { spineTexture } from "./art/spine";
import "./case.css";
import {
  CAMERA_DISTANCE,
  CASE_HEIGHT,
  CASE_WIDTH,
  TAN_HALF_FOV,
} from "./constants";
import {
  buildDiscEnvironment,
  buildStudioEnvironment,
  createCamera,
  createKeyLight,
  createRenderer,
} from "./environment";
import { getCaseGeometries } from "./geometry";
import { createCaseMaterials, getSharedMaterials } from "./materials";
import { snapRigToPose, stepCaseRig, updateContactShadow } from "./motion";
import {
  computeDockPoses,
  computeTargetPose,
  type Dock,
  type HomePoses,
  type Stage,
} from "./poses";
import { buildCaseRig } from "./rig";
import { createCaseSprings, resetCaseSprings } from "./spring";

const VIEW_HEIGHT = 2 * TAN_HALF_FOV * CAMERA_DISTANCE;

export function createCaseScene(container: HTMLElement) {
  const renderer = createRenderer(container);
  const canvas = renderer.domElement;
  const scene = new Scene();
  const camera = createCamera();
  scene.environment = buildStudioEnvironment(renderer).texture;
  scene.add(createKeyLight());

  const shared = getSharedMaterials();
  const materials = createCaseMaterials(shared.white1x1);
  const discEnvironment = buildDiscEnvironment(renderer).texture;
  materials.label.envMap = discEnvironment;
  shared.rim.envMap = discEnvironment;
  const rig = buildCaseRig(getCaseGeometries(), shared, materials);
  scene.add(rig.contactShadow);
  scene.add(rig.holder);

  const springs = createCaseSprings();
  const raycaster = new Raycaster();
  const ndc = new Vector2();

  let pendingLabel: (() => void) | null = null;
  let labelSession = 0;
  let width = 1;
  let height = 1;
  let fit = 1;
  let openFit = 0.85;
  let home: HomePoses | null = null;

  let active = false;
  let open = false;
  let lifted = false;
  let hasNote = false;
  let stage: Stage = "dock";
  let spin = 0;
  let reducedMotion = false;
  let settled = false;
  let onDocked: (() => void) | null = null;

  let raf = 0;
  let lastTs = 0;
  let warming: Promise<unknown> | null = null;

  const render = () => renderer.render(scene, camera);

  const tick = (now: number) => {
    raf = 0;
    if (!active || !home) return;

    const dt = Math.min(Math.max((now - lastTs) / 1000, 0.001), 1 / 30);
    lastTs = now;
    const smoothTime = reducedMotion ? 0 : 0.18;

    const target = computeTargetPose({
      home,
      stage,
      open,
      lifted,
      hasNote,
      spin,
      fit,
      openFit,
      currentRotationY: rig.holder.rotation.y,
    });
    const moving = stepCaseRig(rig, springs, target, smoothTime, dt, hasNote);
    updateContactShadow(rig, materials.shadow, stage !== "present");
    render();

    if (moving) {
      raf = requestAnimationFrame(tick);
    } else if (stage === "dock" && !settled) {
      settled = true;
      onDocked?.();
    }
  };

  const invalidate = () => {
    if (!active || raf) return;
    lastTs = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const cancelLoop = () => {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const revealAll = () => {
    const groups = [rig.root, rig.discGroup, rig.bookletGroup, rig.noteGroup];
    const visible = groups.map((group) => group.visible);
    for (const group of groups) group.visible = true;
    return () => groups.forEach((group, i) => (group.visible = visible[i]));
  };

  const resize = (nextWidth: number, nextHeight: number) => {
    if (nextWidth <= 0 || nextHeight <= 0) return;
    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    const aspect = width / height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);

    const viewWidth = VIEW_HEIGHT * aspect;
    fit = Math.min(
      (0.62 * VIEW_HEIGHT) / CASE_HEIGHT,
      (0.72 * viewWidth) / CASE_WIDTH
    );
    openFit = Math.min(fit * 0.85, (0.9 * viewWidth) / 2.6);
    rig.contactShadow.position.y = (-CASE_HEIGHT / 2) * fit - 0.02;

    if (active) invalidate();
  };

  resize(
    container.clientWidth || window.innerWidth,
    container.clientHeight || window.innerHeight
  );

  return {
    resize,

    warmUp() {
      if (warming) return warming;
      const restore = revealAll();
      const compiled = renderer.compileAsync(scene, camera);
      restore();
      warming = compiled
        .then(() => {
          if (active) return;
          const restoreWarm = revealAll();
          render();
          restoreWarm();
          renderer.clear();
        })
        .catch(() => undefined);
      return warming;
    },

    setReducedMotion(reduced: boolean) {
      reducedMotion = reduced;
    },

    showCase(
      game: ShelfGame,
      img: HTMLImageElement,
      sprites: HTMLImageElement[],
      dock: Dock,
      docked: () => void
    ) {
      materials.applyInitial(
        coverTexture(img),
        spineTexture(sprites, game),
        game.color
      );
      const session = ++labelSession;
      const discLogo = game.disc
        ? loadImage(game.disc).catch(() => null)
        : Promise.resolve(null);
      pendingLabel = () => {
        void discLogo.then((logo) => {
          if (!active || session !== labelSession) return;
          const { map, surface } = labelTextures(game, logo);
          materials.setLabel(map, surface);
          invalidate();
        });
      };

      rig.discGroup.visible = false;
      rig.bookletGroup.visible = false;
      rig.noteGroup.visible = false;
      hasNote = false;

      home = computeDockPoses(
        dock,
        camera,
        width,
        height,
        VIEW_HEIGHT / height
      );

      active = true;
      open = false;
      lifted = false;
      stage = "dock";
      spin = 0;
      settled = false;
      onDocked = docked;
      resetCaseSprings(springs);

      snapRigToPose(rig, home.dock);
      rig.root.visible = true;

      updateContactShadow(rig, materials.shadow, true);
      render();
      invalidate();
    },

    setBack(
      img: HTMLImageElement,
      game: ShelfGame,
      details: BackDetails,
      shots: HTMLImageElement[]
    ) {
      if (!active) return;
      materials.setBack(backTexture(img, game, details, shots));
      invalidate();
    },

    setNote(seed: string, text: string | undefined) {
      if (!active) return;
      hasNote = Boolean(text);
      if (text) {
        materials.setNote(noteTexture(text, seed), tapeTexture(seed));
        rig.noteGroup.visible = Math.abs(rig.lid.rotation.y) > 0.01;
      } else {
        materials.setNote(null, null);
        rig.noteGroup.visible = false;
      }
      invalidate();
    },

    setStage(next: Stage) {
      stage = next;
      settled = false;
      invalidate();
    },

    setOpen(next: boolean) {
      if (next && pendingLabel) {
        const build = pendingLabel;
        pendingLabel = null;
        build();
      }
      open = next;
      settled = false;
      invalidate();
    },

    setLifted(next: boolean) {
      if (lifted === next) return;
      lifted = next;
      invalidate();
    },

    setSpin(radians: number) {
      spin = radians;
      invalidate();
    },

    getSpin() {
      return spin;
    },

    hideCase() {
      pendingLabel = null;
      labelSession++;
      active = false;
      rig.root.visible = false;
      rig.discGroup.visible = false;
      rig.bookletGroup.visible = false;
      rig.noteGroup.visible = false;
      materials.shadow.opacity = 0;
      cancelLoop();
      materials.clearTextures();
      renderer.clear();
    },

    hitTest(clientX: number, clientY: number) {
      if (!active || !rig.root.visible) return false;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      return raycaster.intersectObject(rig.root, true).length > 0;
    },
  };
}
