import type { BotLevel, Card, Color } from '@uh-no/rules';
import type { EmoteKind, HeckleKind, RoomError, RoomEvent } from '../shared/protocol.ts';
import type { Graphics } from './graphics.ts';
import { say } from './i18n.ts';
import type { EndReason } from './useRoom.ts';
import type { VoiceState } from './voice/voice.ts';

/** Teks yang dipakai di beberapa tempat, dan semua istilah kartu. Nama bot ada di `shared/bot-names.ts`. */
export const COLOR_NAMES: Record<Color, string> = { green: say('Green'), red: say('Red'), blue: say('Blue'), yellow: say('Yellow') };

export function cardName(card: Card): string {
  switch (card.kind) {
    case 'number': return say`${COLOR_NAMES[card.color]} ${card.value}`;
    case 'skip': return say`${COLOR_NAMES[card.color]} Skip`;
    case 'reverse': return say`${COLOR_NAMES[card.color]} Reverse`;
    case 'draw2': return say`${COLOR_NAMES[card.color]} +2`;
    case 'wild': return say('Wild');
    case 'wild4': return '+4';
  }
}

/** Kalimat untukmu ditulis sendiri, karena kata kerjanya bisa berbeda dari kalimat untuk pemain lain. */
export function describeEvent(event: RoomEvent, youId: string, nameOf: (id: string) => string): string {
  const mine = event.playerId === youId;
  const who = nameOf(event.playerId);
  const others = event.drew
    .filter((entry) => entry.playerId !== event.playerId)
    .map(({ playerId, count }) => (playerId === youId ? say`You draw ${count}.` : say`${nameOf(playerId)} draws ${count}.`));
  switch (event.kind) {
    case 'start':
      return mine ? say('Round started. You go first.') : say`Round started. ${who} goes first.`;
    case 'play': {
      const card = event.card ? cardName(event.card) : say('a card');
      return [event.jumpIn && say('Jump-in!'), mine ? say`You played ${card}.` : say`${who} played ${card}.`, ...others].filter(Boolean).join(' ');
    }
    case 'timeout':
      if (event.drew.length > 0) return mine ? say('Time’s up, you drew 1 card.') : say`Time’s up, ${who} drew 1 card.`;
      return mine ? say('Your time is up.') : say`${who} ran out of time.`;
    case 'draw':
      if (event.drew.length > 0) return mine ? say('You drew 1 card.') : say`${who} drew 1 card.`;
      return mine ? say('No cards left to draw, so you pass.') : say`No cards left to draw, so ${who} passes.`;
    case 'pass':
      return mine ? say('You kept your card.') : say`${who} kept the card.`;
    case 'ready':
      return mine ? say('You shouted “Uh No!”') : say`${who} shouted “Uh No!”`;
    case 'catch': {
      const target = event.targetId ?? '';
      const caught = mine ? say`You caught ${nameOf(target)} forgetting “Uh No!”.`
        : target === youId ? say`${who} caught you forgetting “Uh No!”.`
        : say`${who} caught ${nameOf(target)} forgetting “Uh No!”.`;
      return [caught, ...others].join(' ');
    }
  }
}

export const HECKLE_ACTIONS: Record<HeckleKind, string> = { tomato: say('Throw a tomato'), smoke: say('Blow smoke'), horn: say('Honk a horn') };

export function describeHeckle(kind: HeckleKind, mine: boolean, who: string): string {
  switch (kind) {
    case 'tomato': return mine ? say('You threw a tomato!') : say`${who} threw a tomato!`;
    case 'smoke': return mine ? say('You blew smoke!') : say`${who} blew smoke!`;
    case 'horn': return mine ? say('You honked a horn!') : say`${who} honked a horn!`;
  }
}

export const EMOTE_TEXT: Record<EmoteKind, { symbol: string; label: string }> = {
  laugh: { symbol: '😂', label: say('Laughing') },
  cry: { symbol: '😭', label: say('Crying') },
  angry: { symbol: '😡', label: say('Angry') },
  shock: { symbol: '😱', label: say('Shocked') },
  clap: { symbol: '👏', label: say('Clapping') },
  fire: { symbol: '🔥', label: say('On fire') },
};

export const BOT_LEVEL_TEXT: Record<BotLevel, string> = { easy: say('Easy'), normal: say('Normal'), hard: say('Hard') };
export const GRAPHICS_TEXT: Record<Graphics, string> = { auto: say('Auto'), high: say('High'), medium: say('Medium'), low: say('Low'), '2d': '2D' };

/** `action`: yang terjadi kalau tombolnya disentuh. `word`: keadaan sekarang. */
export const VOICE_TEXT: Record<VoiceState, { action: string; word: string }> = {
  off: { action: say('Join voice chat'), word: say('Join voice chat') },
  connecting: { action: say('Connecting voice'), word: say('Connecting…') },
  live: { action: say('Mute microphone'), word: say('Microphone on') },
  muted: { action: say('Unmute microphone'), word: say('Microphone muted') },
  listening: { action: say('Your microphone can’t be used, so you can only listen. Leave the voice chat'), word: say('Listening only') },
};

/** Yang dikatakan para bot tentang cara mainnya. */
export const BOT_LEVEL_TALK: Record<BotLevel, string> = {
  easy: say('We play any card that fits, and often forget to shout.'),
  normal: say('We save Wild cards for tight spots, and love to jump in.'),
  hard: say('We remember every card played, and rarely slip up.'),
};

interface Rule {
  title: string;
  text: string;
  /** Contoh kartunya. */
  cards: Card[];
  /** Dengan balon “Uh No!” di sebelah kartunya. */
  shout?: boolean;
}

export const RULES: Rule[] = [
  {
    title: say('Match the color or number.'),
    text: say('Play a card with the same color, number, or symbol as the top card. Can’t? Draw 1, and play it right away if it fits.'),
    cards: [{ id: 0, kind: 'number', color: 'red', value: 7 }, { id: 1, kind: 'number', color: 'blue', value: 7 }],
  },
  {
    title: say('Trip up the next player.'),
    text: say('Skip passes over them, Reverse flips the direction, and +2 makes them draw 2 cards and lose their turn.'),
    cards: [{ id: 0, kind: 'skip', color: 'yellow' }, { id: 1, kind: 'reverse', color: 'green' }, { id: 2, kind: 'draw2', color: 'red' }],
  },
  {
    title: say('Change the color.'),
    text: say('Wild fits any card, and you pick the color. So does +4, and the next player draws 4 cards and loses their turn.'),
    cards: [{ id: 0, kind: 'wild' }, { id: 1, kind: 'wild4' }],
  },
  {
    title: say('One card left? Shout!'),
    text: say('Quickly press “Uh No!”. If you forget, others can press “Caught!” and you draw 2 cards.'),
    cards: [{ id: 0, kind: 'number', color: 'green', value: 3 }],
    shout: true,
  },
  {
    title: say('Jump in.'),
    text: say('Holding a card identical to the top card? Play it right away, even when it isn’t your turn.'),
    cards: [{ id: 0, kind: 'number', color: 'blue', value: 4 }, { id: 1, kind: 'number', color: 'blue', value: 4 }],
  },
  {
    title: say('Collect 500 points.'),
    text: say('The round winner scores the cards left in everyone’s hands: numbers at face value, symbol cards 20, and black cards 50.'),
    cards: [{ id: 0, kind: 'number', color: 'yellow', value: 9 }, { id: 1, kind: 'skip', color: 'blue' }, { id: 2, kind: 'wild4' }],
  },
];

export const INSTALL_STEPS = {
  apple: [say('Tap the Share button. On newer iPhones it’s in the menu next to the address.'), say('Choose “Add to Home Screen”.'), say('Open Uh No! from your home screen.')],
  other: [say('Open the browser menu.'), say('Choose “Add to home screen” or “Install app”.'), say('Open Uh No! from your home screen.')],
};

const ERRORS: Partial<Record<RoomError, string>> = {
  'not-your-turn': say('Too late, the turn has moved on.'),
  'card-not-playable': say('That card doesn’t fit.'),
  'cannot-catch': say('Too late, they’re safe.'),
  'cannot-call-ready': say('Too late, you’ve been caught.'),
  'not-enough-players': say('At least 2 connected players are needed.'),
  'cannot-heckle': say('This table has already finished.'),
  'too-soon': say('Hold on, wait a moment.'),
  'call-full': say('The voice chat is full, with 10 people at most.'),
  'not-host': say('Only the host can start.'),
};

export function errorText(error: RoomError): string {
  return ERRORS[error] ?? say('You can’t do that right now.');
}

export const END_TEXT: Record<EndReason, { title: string; body: string }> = {
  replaced: { title: say('Opened somewhere else'), body: say('Your seat is now used in another tab or window.') },
  roomFull: { title: say('Room is full'), body: say('A room holds 20 people at most.') },
  roomNotFound: { title: say('Room not found'), body: say('Check the code, or create a new room.') },
};
