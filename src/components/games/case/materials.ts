import {
  DataTexture,
  DoubleSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  type Texture,
  UnsignedByteType,
  Vector2,
} from "three";
import { disposeTexture } from "./art/canvas";
import {
  contactShadowTexture,
  filmNormal,
  hubPrintTexture,
  radialDirections,
} from "./art/surfaces";

export interface SharedMaterials {
  white1x1: DataTexture;
  plastic: MeshPhysicalMaterial;
  clear: MeshPhysicalMaterial;
  rim: MeshPhysicalMaterial;
  matte: MeshStandardMaterial;
  hubPrint: MeshStandardMaterial;
  paper: MeshStandardMaterial;
}

const FILM_NORMAL_SCALE = new Vector2(0.1, 0.1);

let cachedSharedMaterials: SharedMaterials | null = null;

export function getSharedMaterials(): SharedMaterials {
  if (cachedSharedMaterials) return cachedSharedMaterials;

  const white1x1 = new DataTexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    RGBAFormat,
    UnsignedByteType
  );
  white1x1.needsUpdate = true;

  cachedSharedMaterials = {
    white1x1,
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
    rim: new MeshPhysicalMaterial({
      color: "#c3c8ce",
      metalness: 0.7,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    }),
    matte: new MeshStandardMaterial({
      color: "#050505",
      roughness: 0.75,
    }),
    hubPrint: new MeshStandardMaterial({
      map: hubPrintTexture(),
      transparent: true,
      roughness: 0.55,
      depthWrite: false,
    }),
    paper: new MeshStandardMaterial({
      color: "#ecebe6",
      roughness: 0.8,
    }),
  };

  return cachedSharedMaterials;
}

function createFilmMaterial(placeholder: Texture) {
  return new MeshPhysicalMaterial({
    map: placeholder,
    roughness: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    clearcoatNormalMap: filmNormal(),
    clearcoatNormalScale: FILM_NORMAL_SCALE,
  });
}

type TextureSlot =
  "cover" | "back" | "spine" | "label" | "labelSurface" | "page" | "tape";

export function createCaseMaterials(placeholder: DataTexture) {
  const cover = createFilmMaterial(placeholder);
  const back = createFilmMaterial(placeholder);
  const spine = createFilmMaterial(placeholder);
  const label = new MeshPhysicalMaterial({
    map: placeholder,
    roughnessMap: placeholder,
    metalnessMap: placeholder,
    iridescenceMap: placeholder,
    roughness: 1,
    metalness: 1,
    anisotropy: 0.8,
    anisotropyMap: radialDirections(),
    iridescence: 0.3,
    iridescenceIOR: 1.5,
    iridescenceThicknessMinimum: 260,
    iridescenceThicknessMaximum: 380,
    shadowSide: DoubleSide,
  });
  const bookletFront = new MeshStandardMaterial({
    map: placeholder,
    roughness: 0.45,
  });
  const page = new MeshStandardMaterial({
    map: placeholder,
    alphaTest: 0.5,
    roughness: 0.92,
  });
  const tape = new MeshStandardMaterial({
    map: placeholder,
    transparent: true,
    depthWrite: false,
    roughness: 0.35,
  });
  const shadow = new MeshBasicMaterial({
    map: contactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });

  const owned: Record<TextureSlot, Texture | null> = {
    cover: null,
    back: null,
    spine: null,
    label: null,
    labelSurface: null,
    page: null,
    tape: null,
  };

  const own = (slot: TextureSlot, texture: Texture | null) => {
    disposeTexture(owned[slot]);
    owned[slot] = texture;
    return texture ?? placeholder;
  };

  const clearTextures = () => {
    const mapped = [cover, bookletFront, back, spine, label, page, tape];
    for (const material of mapped) material.map = placeholder;
    label.roughnessMap = placeholder;
    label.metalnessMap = placeholder;
    label.iridescenceMap = placeholder;
    for (const slot of Object.keys(owned) as TextureSlot[]) own(slot, null);
  };

  return {
    cover,
    back,
    spine,
    label,
    bookletFront,
    page,
    tape,
    shadow,
    applyInitial(coverTex: Texture, spineTex: Texture, backColor: string) {
      clearTextures();
      cover.map = own("cover", coverTex);
      bookletFront.map = coverTex;
      spine.map = own("spine", spineTex);
      back.color.set(backColor);
      label.color.set("#1a1a1a");
    },
    setBack(texture: Texture) {
      back.map = own("back", texture);
      back.color.set("#ffffff");
    },
    setLabel(map: Texture, surface: Texture) {
      label.map = own("label", map);
      const channels = own("labelSurface", surface);
      label.roughnessMap = channels;
      label.metalnessMap = channels;
      label.iridescenceMap = channels;
      label.color.set("#ffffff");
    },
    setNote(pageTex: Texture | null, tapeTex: Texture | null) {
      page.map = own("page", pageTex);
      tape.map = own("tape", tapeTex);
    },
    clearTextures,
  };
}

export type CaseMaterials = ReturnType<typeof createCaseMaterials>;
