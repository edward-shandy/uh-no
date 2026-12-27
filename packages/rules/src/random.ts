/**
 * State generator acak (sfc32). Sengaja 128 bit: seed 32 bit bisa ditebak pemain
 * dengan mencoba semua kemungkinan sampai cocok dengan kartu di tangannya.
 * Di server, isi dengan crypto.getRandomValues(new Uint32Array(4)).
 */
export type RandomState = readonly [number, number, number, number];

export function nextRandom([a, b, c, counter]: RandomState): { value: number; state: RandomState } {
  const sum = (a + b + counter) >>> 0;
  const state: RandomState = [
    (b ^ (b >>> 9)) >>> 0,
    (c + (c << 3)) >>> 0,
    (((c << 21) | (c >>> 11)) + sum) >>> 0,
    (counter + 1) >>> 0,
  ];
  return { value: sum / 2 ** 32, state };
}

export function initRandom(seed: RandomState): RandomState {
  let state = seed;
  for (let i = 0; i < 12; i++) state = nextRandom(state).state;
  return state;
}

export function shuffle<T>(items: readonly T[], random: RandomState): { items: T[]; state: RandomState } {
  const result = [...items];
  let state = random;
  for (let i = result.length - 1; i > 0; i--) {
    const next = nextRandom(state);
    state = next.state;
    const j = Math.floor(next.value * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return { items: result, state };
}
