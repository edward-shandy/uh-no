/** Identitas di tiap room disimpan di perangkat, supaya refresh atau HP terkunci tidak menghilangkan kursi. */
export interface Session {
  name: string;
  token?: string;
}

const NAME_KEY = 'uh-no:name';
const roomKey = (code: string) => `uh-no:room:${code}`;

export function loadSession(code: string): Session | null {
  const saved = localStorage.getItem(roomKey(code));
  return saved === null ? null : (JSON.parse(saved) as Session);
}

export function saveSession(code: string, session: Session): void {
  localStorage.setItem(roomKey(code), JSON.stringify(session));
  localStorage.setItem(NAME_KEY, session.name);
}

export function lastName(): string {
  return localStorage.getItem(NAME_KEY) ?? '';
}
