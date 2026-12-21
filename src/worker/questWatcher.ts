// language: TypeScript, file: src/worker/questWatcher.ts
import { Client, EmbedBuilder } from "discord.js";
import { ClientQuest } from "../client.js";
import { store } from "../store/tokens.js";
import { guildConfig } from "../config/guild.js";

const seenQuests = new Set<string>();
let pollInterval: NodeJS.Timeout | null = null;

export function startQuestWatcher(botClient: Client) {
  if (pollInterval) clearInterval(pollInterval);

  // Roda a primeira vez 15 segundos após ligar (pra dar tempo do bot conectar)
  setTimeout(() => checkNewQuests(botClient), 15_000);

  // Roda a cada 15 minutos
  pollInterval = setInterval(() => checkNewQuests(botClient), 15 * 60 * 1000);
}

async function checkNewQuests(botClient: Client) {
  if (!guildConfig.newMissionsChannelId) return;

  // Usa o token do .env ou o token de algum usuário ativo
  const token = process.env.MONITOR_TOKEN || store.all()[0]?.token;
  if (!token) {
    console.log("[watcher] Nenhum token disponível pra checar novas missões.");
    return;
  }

  try {
    const tempClient = new ClientQuest(token);
    const manager = await tempClient.fetchQuests();
    if (!manager) return;

    const quests = manager.list();

    // Na primeira execução, só salva o cache e não manda nada pro Discord
    if (seenQuests.size === 0) {
      for (const q of quests) seenQuests.add(q.id);
      console.log(`[watcher] Mapeamento inicial: ${seenQuests.size} missões salvas no cache.`);
      return;
    }

    const newQuests = [];
    for (const q of quests) {
      if (!seenQuests.has(q.id)) {
        seenQuests.add(q.id);
        newQuests.push(q);
      }
    }

    if (newQuests.length === 0) return;

    const ch = await botClient.channels.fetch(guildConfig.newMissionsChannelId).catch(() => null);
    if (!ch || !ch.isTextBased() || !("send" in ch)) return;

    for (const q of newQuests) {
      const appName = q.config.application?.name ?? "Desconhecido";
      const questName = q.config.messages?.quest_name ?? "Nova Missão";
      const reward = q.config.rewards_config?.rewards?.[0];
      
      let rewardStr = "Desconhecida";
      if (reward) {
        if (reward.orb_quantity) rewardStr = `${reward.orb_quantity} Orbs`;
        else if (reward.messages?.name) rewardStr = reward.messages.name;
      }

      const expiresTimestamp = Math.floor(new Date(q.config.expires_at).getTime() / 1000);

      const embed = new EmbedBuilder()
        .setTitle("🎉 Nova Missão Disponível!")
        .setColor(0x5865f2)
        .setDescription(`A missão **${questName}** foi adicionada para o jogo **${appName}**!`)
        .addFields(
          { name: "Recompensa", value: `\`${rewardStr}\``, inline: true },
          { name: "Expira em", value: `<t:${expiresTimestamp}:R>`, inline: true }
        )
        .setTimestamp();

      if (q.config.assets?.hero) {
        embed.setImage(q.config.assets.hero);
      }

      // @ts-ignore
      await ch.send({ embeds: [embed] });
    }
    
    console.log(`[watcher] Enviadas ${newQuests.length} novas missões para o canal.`);
  } catch (e: any) {
    if (!e.message.includes("401")) {
      console.error("[watcher] erro ao buscar novas missões:", e.message);
    }
  }
}