import {
  Suspense,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  Shape,
  TorusGeometry,
  Vector2,
  Vector3,
  type Camera,
  type Material,
  type Texture,
} from "three";
import type { ShelfGame } from "@/lib/games";
import {
  backTexture,
  coverTexture,
  filmNormal,
  labelTexture,
  noteTexture,
  spineTexture,
  tapeTexture,
} from "./caseArt";
import { useBackDetails, type BackDetails } from "./backDetails";
import { NOTE_PAGE } from "./notePage";
import { fontsLoaded, loadFonts, loadHand } from "./fonts";
import { loadedImage, loadImage } from "./images";

export interface Dock {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GameCaseProps {
  game: ShelfGame;
  open?: boolean;
  dock?: Dock;
  stage?: "dock" | "pull" | "present";
  spin?: RefObject<number>;
  reducedMotion?: boolean;
  onReady?: () => void;
  onDocked?: () => void;
  onToggle?: () => void;
}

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

export const TAU = Math.PI * 2;
const PULL = 0.5;

export function squareUp(angle: number) {
  return Math.round(angle / TAU) * TAU;
}

type Pose = {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
};

export function useFit() {
  const viewport = useThree((s) => s.viewport);
  const fit = Math.min(
    (0.62 * viewport.height) / H,
    (0.72 * viewport.width) / W
  );
  const open = Math.min(fit * 0.85, (0.9 * viewport.width) / 2.6);
  return { fit, open, floor: (-H / 2) * fit };
}

function dockPoses(
  dock: Dock,
  camera: Camera,
  size: { width: number; height: number },
  unitsPerPx: number
) {
  const ray = new Vector3(
    ((dock.x + dock.width / 2) / size.width) * 2 - 1,
    -((dock.y + dock.height / 2) / size.height) * 2 + 1,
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
  const scale = (dock.height * unitsPerPx) / H;
  const center = face.clone().addScaledVector(toCamera, (-W / 2) * scale);
  const pulled = center.clone().addScaledVector(toCamera, PULL);
  const rotation: [number, number, number] = [
    0,
    Math.atan2(toCamera.z, -toCamera.x),
    -Math.asin(toCamera.y),
  ];
  return {
    dock: { position: center.toArray(), rotation, scale } as Pose,
    pull: { position: pulled.toArray(), rotation, scale } as Pose,
  };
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

const outline = () => rounded(W - 2 * BEVEL, H - 2 * BEVEL, CORNER - BEVEL);
const rimShape = outline();
rimShape.holes.push(rounded(W - 2 * T, H - 2 * T, CORNER - T));

const geometry = {
  panel: slab(outline(), T),
  rim: slab(rimShape, D - 2 * T),
  sleeve: new PlaneGeometry(W - 2 * INSET, H - 2 * INSET),
  spine: new PlaneGeometry(D - 0.006, H - 2 * CORNER),
  booklet: new BoxGeometry(W - 0.15, H - 0.16, 0.008),
  clip: new BoxGeometry(0.18, 0.05, 0.018),
  trayLip: new TorusGeometry(0.625, 0.007, 8, 128),
  hub: new CylinderGeometry(0.068, 0.074, 0.034, 32),
  hubCap: new CylinderGeometry(0.03, 0.03, 0.05, 24),
  discEdge: new CylinderGeometry(0.6, 0.6, 0.012, 128, 1, true),
  discRim: new RingGeometry(0.58, 0.6, 128),
  discLabel: new RingGeometry(0.19, 0.58, 128, 1),
  discMirror: new RingGeometry(0.17, 0.19, 96),
  discHub: new RingGeometry(0.075, 0.17, 96),
  stackRing: new TorusGeometry(0.182, 0.004, 6, 96),
  page: new PlaneGeometry(NOTE_PAGE.width, NOTE_PAGE.height),
  tape: new PlaneGeometry(0.3, 0.09),
};

function useArt(
  img: HTMLImageElement,
  sprites: HTMLImageElement[],
  game: ShelfGame
) {
  const { title, meta, tone, font, fit, index, hasLogo } = game;
  const art = useMemo(
    () => ({
      cover: coverTexture(img, fit),
      spine: spineTexture(sprites, game),
      label: labelTexture(img, game),
    }),
    [img, sprites, title, meta, tone, font, fit, index, hasLogo]
  );

  useEffect(() => () => Object.values(art).forEach((t) => t.dispose()), [art]);
  return art;
}

function useBack(
  img: HTMLImageElement,
  game: ShelfGame,
  details: BackDetails | undefined
) {
  const { title, meta, color } = game;
  const back = useMemo(
    () => backTexture(img, game, details),
    [img, title, meta, color, details]
  );
  useEffect(() => () => back.dispose(), [back]);
  return back;
}

const filmScale = new Vector2(0.1, 0.1);

function Film({ map }: { map: Texture }) {
  return (
    <meshPhysicalMaterial
      map={map}
      roughness={0.55}
      clearcoat={1}
      clearcoatRoughness={0.05}
      clearcoatNormalMap={filmNormal()}
      clearcoatNormalScale={filmScale}
    />
  );
}

const material = {
  plastic: new MeshPhysicalMaterial({
    color: "#0b0b0c",
    roughness: 0.34,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
  }),
  clear: new MeshPhysicalMaterial({
    color: "#dfe7ec",
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    clearcoat: 1,
    depthWrite: false,
  }),
  edge: new MeshStandardMaterial({
    color: "#cfd3d9",
    metalness: 1,
    roughness: 0.25,
  }),
  rim: new MeshStandardMaterial({
    color: "#cfd3d9",
    metalness: 1,
    roughness: 0.18,
  }),
  mirror: new MeshStandardMaterial({
    color: "#cfd3d9",
    metalness: 1,
    roughness: 0.1,
  }),
  paper: new MeshStandardMaterial({ color: "#ecebe6", roughness: 0.8 }),
};

function Note({ seed, text }: { seed: string; text: string }) {
  use(loadHand());
  const art = useMemo(
    () => ({ page: noteTexture(text, seed), tape: tapeTexture(seed) }),
    [text, seed]
  );
  useEffect(() => () => Object.values(art).forEach((t) => t.dispose()), [art]);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => invalidate(), [art, invalidate]);

  return (
    <group
      position={[W / 2 + 0.02, 0.02, -T - 0.0095]}
      rotation={[0, Math.PI, 0.025]}
    >
      <Part geometry={geometry.page}>
        <meshStandardMaterial map={art.page} alphaTest={0.5} roughness={0.92} />
      </Part>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={geometry.tape}
          position={[
            side * (NOTE_PAGE.width / 2 - 0.05),
            NOTE_PAGE.height / 2 - 0.04,
            0.0012,
          ]}
          rotation={[0, 0, -side * 0.7]}
          receiveShadow
        >
          <meshStandardMaterial
            map={art.tape}
            transparent
            depthWrite={false}
            roughness={0.35}
          />
        </mesh>
      ))}
    </group>
  );
}

function Part({
  children,
  ...props
}: {
  geometry: BufferGeometry;
  material?: Material;
  children?: ReactNode;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <mesh castShadow receiveShadow {...props}>
      {children}
    </mesh>
  );
}

export function GameCase({
  game,
  open = false,
  dock,
  stage = "present",
  spin,
  reducedMotion = false,
  onReady,
  onDocked,
  onToggle,
}: GameCaseProps) {
  if (!fontsLoaded()) use(loadFonts());
  const img = loadedImage(game.cover) ?? use(loadImage(game.cover));
  const sprite = loadedImage(game.sprite) ?? use(loadImage(game.sprite));
  const logos = loadedImage(game.logos) ?? use(loadImage(game.logos));
  const sprites = useMemo(
    () => (game.hasLogo ? [sprite, logos] : [sprite]),
    [sprite, logos, game.hasLogo]
  );
  const art = useArt(img, sprites, game);
  const details = useBackDetails(game.id);
  const back = useBack(img, game, details);
  const root = useRef<Group>(null);
  const lid = useRef<Group>(null);
  const settled = useRef(false);
  const [lifted, setLifted] = useState(false);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const viewport = useThree((s) => s.viewport);
  const fit = useFit();

  const home = useMemo(
    () => dock && dockPoses(dock, camera, size, viewport.height / size.height),
    [dock, camera, size, viewport.height]
  );
  const away = home && stage !== "present" ? home[stage] : null;

  const poses: Record<"rest" | "lifted" | "open", Pose> = {
    rest: { position: [0, 0, 0], rotation: [0, 0.25, 0], scale: fit.fit },
    lifted: {
      position: [0, 0.03 * fit.fit, 0.15],
      rotation: [0, 0.1, 0],
      scale: fit.fit,
    },
    open: {
      position: [0.635 * fit.open, 0, 0],
      rotation: [0, details?.note ? -0.12 : -0.35, 0],
      scale: fit.open,
    },
  };

  useLayoutEffect(() => {
    if (!root.current || !home) return;
    root.current.position.set(...home.dock.position);
    root.current.rotation.set(...home.dock.rotation);
    root.current.scale.setScalar(home.dock.scale);
    invalidate();
  }, []);

  useLayoutEffect(() => invalidate(), [art, back, invalidate]);
  useEffect(() => {
    settled.current = false;
    invalidate();
  }, [open, lifted, stage, invalidate]);
  useEffect(() => onReady?.(), [art, onReady]);

  useFrame((_, delta) => {
    if (!root.current || !lid.current) return;
    const dt = Math.min(delta, 1 / 30);
    const time = reducedMotion ? 0 : 0.18;
    const pose =
      away ?? (open ? poses.open : lifted ? poses.lifted : poses.rest);
    const r = root.current.rotation;
    const [x, , z] = pose.rotation;
    let y = pose.rotation[1];
    if (away) y += squareUp(r.y - y);
    else y += spin?.current ?? 0;
    const moving = [
      easing.damp3(root.current.position, pose.position, time, dt),
      easing.dampAngle(r, "x", x, time, dt),
      easing.damp(r, "y", y, time, dt),
      easing.dampAngle(r, "z", z, time, dt),
      easing.damp3(root.current.scale, pose.scale, time, dt),
      easing.damp(
        lid.current.rotation,
        "y",
        open && !away ? (details?.note ? LID_FLAT : LID_OPEN) : 0,
        time,
        dt
      ),
    ].some(Boolean);
    if (moving) invalidate();
    else if (stage === "dock" && !settled.current) {
      settled.current = true;
      onDocked?.();
    }
  });

  return (
    <group
      ref={root}
      rotation-order="YZX"
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (e.pointerType === "mouse") setLifted(true);
      }}
      onPointerOut={() => setLifted(false)}
    >
      <Part
        geometry={geometry.panel}
        material={material.plastic}
        position={[0, 0, -D / 2 + T / 2]}
      />
      <Part geometry={geometry.rim} material={material.plastic} />
      <Part
        geometry={geometry.sleeve}
        position={[0, 0, -D / 2 - 0.001]}
        rotation={[0, Math.PI, 0]}
      >
        <Film map={back} />
      </Part>
      <Part
        geometry={geometry.spine}
        position={[-W / 2 - 0.001, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      >
        <Film map={art.spine} />
      </Part>

      <Part
        geometry={geometry.trayLip}
        material={material.plastic}
        position={[0, 0, -D / 2 + T]}
      />
      <Part
        geometry={geometry.hub}
        material={material.plastic}
        position={[0, 0, -D / 2 + T + 0.017]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <Part
        geometry={geometry.hubCap}
        material={material.plastic}
        position={[0, 0, -D / 2 + T + 0.025]}
        rotation={[Math.PI / 2, 0, 0]}
      />

      <group position={[0, 0, DISC_Z]}>
        <Part
          geometry={geometry.discEdge}
          material={material.edge}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Part
          geometry={geometry.discRim}
          material={material.rim}
          position={[0, 0, 0.006]}
        />
        <Part geometry={geometry.discLabel} position={[0, 0, 0.0065]}>
          <meshPhysicalMaterial
            map={art.label}
            roughness={0.6}
            clearcoat={0.35}
            clearcoatRoughness={0.35}
          />
        </Part>
        <Part
          geometry={geometry.discMirror}
          material={material.mirror}
          position={[0, 0, 0.006]}
        />
        <Part
          geometry={geometry.discHub}
          material={material.clear}
          position={[0, 0, 0.006]}
        />
        <Part
          geometry={geometry.stackRing}
          material={material.clear}
          position={[0, 0, 0.006]}
        />
      </group>

      <group ref={lid} position={[-W / 2, 0, D / 2]}>
        <Part
          geometry={geometry.panel}
          material={material.plastic}
          position={[W / 2, 0, -T / 2]}
        />
        <Part geometry={geometry.sleeve} position={[W / 2, 0, 0.001]}>
          <Film map={art.cover} />
        </Part>
        <Part
          geometry={geometry.booklet}
          position={[W / 2 + 0.01, 0, -T - 0.004]}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <primitive
              key={i}
              object={material.paper}
              attach={`material-${i}`}
            />
          ))}
          <meshStandardMaterial
            attach="material-5"
            map={art.cover}
            roughness={0.45}
          />
        </Part>
        {[1, -1].map((side) => (
          <Part
            key={side}
            geometry={geometry.clip}
            material={material.plastic}
            position={[W / 2, side * (H / 2 - 0.09), -T - 0.009]}
          />
        ))}
        {details?.note && (
          <Suspense fallback={null}>
            <Note seed={game.id} text={details.note} />
          </Suspense>
        )}
      </group>
    </group>
  );
}
