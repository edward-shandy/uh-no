import { LinearFilter, SRGBColorSpace, SphereGeometry, TextureLoader, type Texture } from 'three';
import { PANORAMA } from './layout.ts';
import panorama from './room.webp';

const RADIANS = Math.PI / 180;

export let roomTexture: Texture | null = null;

/** Ditunggu sebelum meja 3D muncul; kalau tidak, kartunya sempat melayang tanpa meja. */
export async function loadRoom(): Promise<void> {
  if (roomTexture) return;
  const texture = await new TextureLoader().loadAsync(panorama);
  texture.colorSpace = SRGBColorSpace;
  // Gambarnya selalu diperbesar, jadi versi kecilnya cuma makan memori.
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  roomTexture = texture;
}

/** Bagian dalam bola di sekeliling matamu, tempat panorama ruangan dan mejanya (art/room.py) ditempel. */
const { side, up, down } = PANORAMA;
export const roomGeometry = new SphereGeometry(30, 96, 40, -(side + 90) * RADIANS, 2 * side * RADIANS, (90 - up) * RADIANS, (up + down) * RADIANS).scale(-1, 1, 1);
