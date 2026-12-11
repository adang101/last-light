/**
 * Squad materials: a handful of flat zones per unit (fabric, painted armour, webbing, metal, visor,
 * accent), built once per boot and shared by every unit. Flat painted armour plates, like the kit's
 * painted panels, so soldiers and buildings read as one art set.
 */
import * as THREE from 'three';
import { glow, plain } from '../../kit/builder';

export type SquadClass = 'rifleman' | 'marksman' | 'heavy' | 'medic';

export interface ClassMats {
  fabric: THREE.Material;
  fabricDark: THREE.Material;
  armour: THREE.Material;
  armourDark: THREE.Material;
  accent: THREE.Material;
  hood: THREE.Material;
  white: THREE.Material;
}

export interface SharedMats {
  webbing: THREE.Material;
  rubber: THREE.Material;
  glove: THREE.Material;
  boot: THREE.Material;
  mud: THREE.Material;
  gun: THREE.Material;
  gunDark: THREE.Material;
  poly: THREE.Material;
  smoke: THREE.Material;
  amber: THREE.Material;
  lensCyan: THREE.Material;
  lensRed: THREE.Material;
  red: THREE.Material;
  green: THREE.Material;
  white: THREE.Material;
  brass: THREE.Material;
}

let shared: SharedMats | null = null;
const byClass = new Map<SquadClass, ClassMats>();

export function sharedMats(): SharedMats {
  shared ??= {
    webbing: plain(0x1d2024, 0.92),
    rubber: plain(0x131416, 0.95),
    glove: plain(0x26292b, 0.8),
    boot: plain(0x2c2924, 0.78),
    mud: plain(0x4b4234, 0.95),
    gun: plain(0x3c434b, 0.42, 0.65),
    gunDark: plain(0x22262b, 0.5, 0.45),
    poly: plain(0x2d3135, 0.7, 0.1),
    smoke: new THREE.MeshStandardMaterial({
      color: 0x1b2a33,
      roughness: 0.08,
      metalness: 0.9,
      envMapIntensity: 3,
      emissive: 0x0c2a38,
      emissiveIntensity: 0.5,
    }),
    amber: new THREE.MeshStandardMaterial({
      color: 0xa8641a,
      roughness: 0.12,
      metalness: 0.55,
      envMapIntensity: 2.2,
      emissive: 0xd88a1e,
      emissiveIntensity: 0.7,
    }),
    lensCyan: glow(0x4fe0ff, 3),
    lensRed: glow(0xff4a3a, 3),
    red: plain(0xb8302a, 0.55, 0.1),
    green: plain(0x3fae62, 0.55, 0.05),
    white: plain(0xe9e7de, 0.6),
    brass: plain(0xb59b52, 0.45, 0.6),
  };
  return shared;
}

interface Palette {
  fabric: number;
  fabricDark: number;
  armour: number;
  armourDark: number;
  accent: number;
  hood: number;
}

const PALETTES: Record<SquadClass, Palette> = {
  // Olive drab standard issue with a warm amber stripe.
  rifleman: {
    fabric: 0x4c523f,
    fabricDark: 0x373c2e,
    armour: 0x6d7952,
    armourDark: 0x4c5440,
    accent: 0xe0a22e,
    hood: 0x4c523f,
  },
  // Cold slate, lighter kit, cyan optic.
  marksman: {
    fabric: 0x4c5967,
    fabricDark: 0x37414c,
    armour: 0x74889d,
    armourDark: 0x4c5b6b,
    accent: 0x4fc3d6,
    hood: 0x3f4a56,
  },
  // Dusty khaki heavy plate with warning red.
  heavy: {
    fabric: 0x7b6d4c,
    fabricDark: 0x574d37,
    armour: 0xa68f58,
    armourDark: 0x76663f,
    accent: 0xd8442f,
    hood: 0x6a5d40,
  },
  // Off-white field-medic kit with a green stripe.
  medic: {
    fabric: 0x66705a,
    fabricDark: 0x474f3f,
    armour: 0xdcd9cc,
    armourDark: 0xa9a799,
    accent: 0x3fae62,
    hood: 0x66705a,
  },
};

export function classMats(c: SquadClass): ClassMats {
  let m = byClass.get(c);
  if (m) return m;
  const p = PALETTES[c];
  // Flat painted plates: the crisp chamfers and the lighting carry the form (no noise splotches).
  const paint = (col: number) => plain(col, 0.58, 0.12);
  m = {
    fabric: plain(p.fabric, 0.95),
    fabricDark: plain(p.fabricDark, 0.95),
    armour: paint(p.armour),
    armourDark: paint(p.armourDark),
    accent: plain(p.accent, 0.55, 0.05),
    hood: plain(p.hood, 1),
    white: plain(0xe9e7de, 0.6),
  };
  byClass.set(c, m);
  return m;
}
