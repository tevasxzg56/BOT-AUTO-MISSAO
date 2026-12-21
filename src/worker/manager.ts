// language: TypeScript, file: src/worker/manager.ts
import { store } from "../store/tokens.js";
import { startMission, type MissionSnapshot, type MissionReport } from "./mission.js";
import type { Client } from "discord.js";
import { sendPublicCompletionLog } from "../commands/logspublicas.js";

export async function launch(userId: string, client: Client, notify?: (msg: string) => void) {
  const s = store.get(userId);
  if (!s) throw new Error("no session");
  if (s.running) return s;

  const handle = startMission(s.token, {
    onReady: (u) => {
      s.running = true;
      s.startedAt = Date.now();
      s.username = u.username;
      s.error = undefined;
      console.log(`[${userId}] logged as ${u.username} (${u.id})`);
      notify?.(`✅ logado como **${u.username}**`);
    },
    onEnroll: (name) => {
      console.log(`[${userId}] enrolling: ${name}`);
    },
    onProgress: (snap: MissionSnapshot) => {
      s.snapshot = snap;
      const now = Date.now();
      const last = (s as any)._lastLog ?? 0;
      if (now - last >= 30_000) {
        (s as any)._lastLog = now;
        const running = snap.quests.filter((q) => q.status === "Running").length;
        console.log(`[${userId}] ${running} running / ${snap.quests.length} total`);
      }
    },
    onQuestDone: (name, ok, reward, durationSeconds) => {
      console.log(`[${userId}] ${ok ? "✓" : "✗"} ${name} → ${reward}`);
      notify?.(`${ok ? "✓" : "✗"} **${name}**`);
      // AQUI FOI REMOVIDO O ENVIO DO LOG (ele vai pro onDone agora)
    },
    onDone: (report: MissionReport) => {
      const okResults = report.results.filter((r) => r.ok);
      console.log(`[${userId}] finished: ${okResults.length}/${report.results.length}`);
      s.running = false;
      s.handle = null;
      notify?.(`🏁 concluído: ${okResults.length}/${report.results.length}`);
      
      // AQUI: Envia o embed único se pelo menos 1 missão deu certo
      if (okResults.length > 0 && s.username) {
        void sendPublicCompletionLog(
          client, 
          userId, 
          s.username, 
          okResults.map(r => ({ name: r.name, reward: r.reward }))
        );
      }
    },
    onError: (e) => {
      console.error(`[${userId}] mission error:`, e.message);
      s.error = e.message;
      s.running = false;
      s.handle = null;
      notify?.(`❌ ${e.message}`);
    },
  });

  s.handle = handle;
  return s;
}

export function stop(userId: string) {
  const s = store.get(userId);
  if (!s) return false;
  s.handle?.destroy();
  s.handle = null;
  s.running = false;
  return true;
}
