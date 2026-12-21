// language: TypeScript, file: src/store/tokens.ts
// *em memória — restart do bot = todo mundo perde a sessão. troque por sqlite antes
//  de produção real. token de user em plaintext em disco é o pior cenário possível.*
import type { UserSession } from "../types.js";

const sessions = new Map<string, UserSession>();

export const store = {
  set(userId: string, token: string): UserSession {
    const existing = sessions.get(userId);
    existing?.handle?.destroy();
    const s: UserSession = {
      userId, token, handle: null,
      running: false, startedAt: 0,
      snapshot: null, error: undefined,
    };
    sessions.set(userId, s);
    return s;
  },
  get(userId: string) { return sessions.get(userId); },
  delete(userId: string) {
    const s = sessions.get(userId);
    s?.handle?.destroy();
    sessions.delete(userId);
  },
  all() { return [...sessions.values()]; },
};