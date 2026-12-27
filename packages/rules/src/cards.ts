export const COLORS = ['green', 'red', 'blue', 'yellow'] as const;
export type Color = (typeof COLORS)[number];

const COLORED_ACTIONS = ['skip', 'reverse', 'draw2'] as const;
const WILDS = ['wild', 'wild4'] as const;

export type NumberCard = { readonly id: number; readonly kind: 'number'; readonly color: Color; readonly value: number };
export type ColoredActionCard = { readonly id: number; readonly kind: (typeof COLORED_ACTIONS)[number]; readonly color: Color };
export type WildCard = { readonly id: number; readonly kind: (typeof WILDS)[number] };
export type Card = NumberCard | ColoredActionCard | WildCard;

export function isWild(card: Card): card is WildCard {
  return card.kind === 'wild' || card.kind === 'wild4';
}

/** 108 kartu: 76 angka (satu 0 dan dua 1–9 per warna), 24 aksi berwarna, 8 pilih warna. */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const color of COLORS) {
    deck.push({ id: deck.length, kind: 'number', color, value: 0 });
    for (let copy = 0; copy < 2; copy++) {
      for (let value = 1; value <= 9; value++) deck.push({ id: deck.length, kind: 'number', color, value });
      for (const kind of COLORED_ACTIONS) deck.push({ id: deck.length, kind, color });
    }
  }
  for (const kind of WILDS) {
    for (let copy = 0; copy < 4; copy++) deck.push({ id: deck.length, kind });
  }
  return deck;
}

/** Nilai kartu untuk skor: angka sesuai angkanya, aksi berwarna 20, pilih warna 50. */
export function cardPoints(card: Card): number {
  if (card.kind === 'number') return card.value;
  return isWild(card) ? 50 : 20;
}

/** Rebutan hanya untuk kartu yang persis sama. Kartu pilih warna tidak ikut karena tidak punya warna sendiri. */
export function canJumpIn(card: Card, top: Card): boolean {
  if (isWild(card) || isWild(top) || card.color !== top.color || card.kind !== top.kind) return false;
  return card.kind !== 'number' || top.kind !== 'number' || card.value === top.value;
}

export function canPlayOn(card: Card, top: Card, activeColor: Color): boolean {
  if (isWild(card)) return true;
  if (card.color === activeColor) return true;
  if (card.kind === 'number') return top.kind === 'number' && card.value === top.value;
  return card.kind === top.kind;
}
