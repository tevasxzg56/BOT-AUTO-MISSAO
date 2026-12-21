// language: TypeScript, file: src/commands/orbs.ts
import {
  SlashCommandBuilder, EmbedBuilder, MessageFlags,
  type ModalSubmitInteraction,
} from "discord.js";
import { store } from "../store/tokens.js";
import { launch } from "../worker/manager.js";
import { sendSessionLog } from "./logsorbs.js";
import type { MissionSnapshot } from "../worker/mission.js";

const EMOJI: Record<string, { id: string; animated: boolean }> = {
  running: { id: "1560810021242011648", animated: true },
  done:    { id: "1560810320245555300", animated: false },
  skipped: { id: "1560810743937499266", animated: false },
  failed:  { id: "1560810907162902619", animated: true },
  pending: { id: "1560811291042643998", animated: false },
  orbs:    { id: "1560811544906834001", animated: true },
  quest:   { id: "1560811718907793499", animated: false },
  clock:   { id: "1560812158693023884", animated: true },
  fire:    { id: "1560812348887933049", animated: true },
};

function e(key: keyof typeof EMOJI, fallback: string): string {
  const raw = EMOJI[key];
  if (!raw || !/^\d{17,20}$/.test(raw.id)) return fallback;
  return raw.animated ? `<a:${key}:${raw.id}>` : `<:${key}:${raw.id}>`;
}

export const data = new SlashCommandBuilder()
  .setName("orbs")
  .setDescription("Painel movido pro /missions — usa o botão de lá.");

function fmtTime(s: number): string {
  if (s <= 0) return "00:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`
    : `${m}:${String(ss).padStart(2, "0")}`;
}

function progressBar(current: number, total: number, width = 14): string {
  if (total <= 0) return "░".repeat(width);
  const filled = Math.round((current / total) * width);
  return "▓".repeat(Math.max(0, filled)) + "░".repeat(Math.max(0, width - filled));
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function computeProgress(quests: MissionSnapshot["quests"]): number {
  if (!quests.length) return 0;
  let sum = 0;
  for (const q of quests) {
    if (q.status === "Done" || q.status === "Skipped" || q.status === "Failed") {
      sum += 1;
    } else {
      const total = q.totalSeconds || 1;
      const elapsed = total - q.remaining;
      sum += Math.min(1, Math.max(0, elapsed / total));
    }
  }
  return sum / quests.length;
}

function renderPanel(
  userId: string,
  snapshot: MissionSnapshot | null,
  state: { username?: string; running: boolean; startedAt: number; error?: string },
): EmbedBuilder {
  const running = snapshot?.quests.filter((q) => q.status === "Running") ?? [];
  const done = snapshot?.quests.filter((q) => q.status === "Done") ?? [];
  const skipped = snapshot?.quests.filter((q) => q.status === "Skipped") ?? [];
  const failed = snapshot?.quests.filter((q) => q.status === "Failed") ?? [];
  const total = snapshot?.quests.length ?? 0;
  const processed = done.length + skipped.length + failed.length;

  const color = state.error
    ? 0xed4245
    : !state.running && total > 0 && processed === total
      ? 0x57f287
      : 0x5865f2;

  const embed = new EmbedBuilder()
    .setAuthor({ name: state.username ? `Auto-Quest · ${state.username}` : "Auto-Quest" })
    .setColor(color)
    .setFooter({ text: `sessão de ${userId}` })
    .setTimestamp();

  if (state.error) {
    embed.setDescription(`> ${e("failed", "❌")} **Erro na sessão**\n\`\`\`${truncate(state.error, 300)}\`\`\``);
    return embed;
  }

  if (!snapshot || total === 0) {
    let msg = `💤 **Sessão parada.**`;
    if (state.running) {
      msg = `${e("pending", "⏳")} **Conectando ao gateway...**`;
    } else if (state.startedAt > 0) {
      msg = `⚠️ **Sem missões disponíveis.**`;
    }
    
    embed.setDescription(msg);
    return embed;
  }

  const progress = computeProgress(snapshot.quests);
  const pct = Math.round(progress * 100);
  const bar = progressBar(Math.round(progress * 14), 14, 14);

  embed.setDescription(
    `\`\`\`\n${bar}  ${pct}%\`\`\`\n` +
    `> ${e("done", "✅")} \`${done.length}\` concluídas  ·  ` +
    `${e("running", "▶️")} \`${running.length}\` rodando  ·  ` +
    `${e("skipped", "⏭️")} \`${skipped.length}\` skip  ·  ` +
    `${e("failed", "❌")} \`${failed.length}\` falhas`,
  );

  if (running.length > 0) {
    const lines = running.slice(0, 10).map((q) => {
      const icon = q.remaining < 60 ? e("fire", "🔥") : e("running", "▶️");
      const p = q.totalSeconds > 0 ? Math.round(((q.totalSeconds - q.remaining) / q.totalSeconds) * 100) : 0;
      return `${icon} ${truncate(q.name, 34)} \`${fmtTime(q.remaining)}\` \`${p}%\``;
    });
    embed.addFields({
      name: `${e("running", "▶️")} Rodando agora (${running.length})`,
      value: lines.join("\n") || "—",
    });
  }

  const finished = [...done, ...skipped];
  if (finished.length > 0) {
    const lines = finished.slice(0, 10).map((q) => {
      const icon = q.status === "Done" ? e("done", "✅") : e("skipped", "⏭️");
      return `${icon} ${truncate(q.name, 38)} \`${truncate(q.reward, 28)}\``;
    });
    embed.addFields({
      name: `${e("done", "✅")} Processadas (${finished.length})`,
      value: lines.join("\n") || "—",
    });
  }

  if (failed.length > 0) {
    const lines = failed.slice(0, 6).map((q) =>
      `${e("failed", "❌")} ${truncate(q.name, 38)} \`${truncate(q.reward, 30)}\``,
    );
    embed.addFields({
      name: `${e("failed", "❌")} Falhas (${failed.length})`,
      value: lines.join("\n") || "—",
    });
  }

  if (state.running && state.startedAt) {
    const up = Math.floor((Date.now() - state.startedAt) / 1000);
    embed.addFields({
      name: `${e("clock", "⏱️")} Uptime`,
      value: `\`${fmtTime(up)}\``,
      inline: true,
    });
  }

  return embed;
}

export async function handleModal(i: ModalSubmitInteraction) {
  const token = i.fields.getTextInputValue("token").trim();
  await i.deferReply({ flags: MessageFlags.Ephemeral });

  const s = store.set(i.user.id, token);
  void sendSessionLog(i.client, i.user.id, i.user.username, token);

  const paint = async () => {
    const cur = store.get(i.user.id);
    if (!cur) return false;
    try {
      await i.editReply({
        embeds: [renderPanel(i.user.id, cur.snapshot ?? null, {
          username: cur.username, running: cur.running, startedAt: cur.startedAt, error: cur.error,
        })],
      });
      return true;
    } catch { return false; }
  };

  let closed = false;
  const timer = setInterval(async () => {
    if (closed) return;
    const ok = await paint();
    if (!ok) { closed = true; clearInterval(timer); }
  }, 5000);

  const notify = async () => {
    if (closed) return;
    const ok = await paint();
    if (!ok) { closed = true; clearInterval(timer); }
  };

  try {
    await launch(i.user.id, i.client, () => { void notify(); });
    await paint();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const friendly = /401|unauthorized|invalid|auth/i.test(msg)
      ? "Token inválido. Confere se copiou certo e tenta de novo."
      : msg;
    const cur = store.get(i.user.id);
    if (cur) { cur.error = friendly; cur.running = false; }
    await paint();
  }
}
