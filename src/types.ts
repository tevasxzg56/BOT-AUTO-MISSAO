// language: TypeScript, file: src/types.ts
import type { MissionSnapshot } from "./worker/mission.js";

export interface UserSession {
  userId: string;
  token: string;
  handle: { client: unknown; destroy: () => void } | null;
  running: boolean;
  startedAt: number;
  username?: string;
  snapshot?: MissionSnapshot | null;
  error?: string;
}