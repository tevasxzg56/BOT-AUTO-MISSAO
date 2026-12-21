// language: TypeScript, file: src/index.ts
import "dotenv/config";
import {
  Client, GatewayIntentBits, Events, REST, Routes,
  type Interaction,
} from "discord.js";
import * as orbs from "./commands/orbs.js";
import * as logsorbs from "./commands/logsorbs.js";
import * as logspublicas from "./commands/logspublicas.js";
import * as novasmissoes from "./commands/novasmissoes.js";
import * as missions from "./commands/missions.js";
import * as register from "./commands/register.js";
import { guildConfig } from "./config/guild.js";
import { startQuestWatcher } from "./worker/questWatcher.js";

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
if (!BOT_TOKEN) throw new Error("DISCORD_BOT_TOKEN missing in .env");

if (!guildConfig.id || guildConfig.id === "SEU_GUILD_ID_AQUI" || !/^\d{17,20}$/.test(guildConfig.id)) {
  throw new Error("GUILD_ID inválido. Define no .env com o ID do teu servidor.");
}

const GUILD_ID = guildConfig.id;
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const commands = [
  register.data.toJSON(),
  logsorbs.data.toJSON(),
  logspublicas.data.toJSON(),
  novasmissoes.data.toJSON(),
  missions.data.toJSON(),
];

client.once(Events.ClientReady, async (c) => {
  const rest = new REST({ version: "10" }).setToken(BOT_TOKEN);
  
  await rest.put(Routes.applicationGuildCommands(c.user.id, GUILD_ID), { body: commands });
  await rest.put(Routes.applicationCommands(c.user.id), { body: [] });

  console.log(`[host] logged as ${c.user.tag} | comandos restritos ao guild ${GUILD_ID}`);
  startQuestWatcher(c);
});

client.on(Events.InteractionCreate, async (i: Interaction) => {
  try {
    if (!i.inGuild() || i.guildId !== GUILD_ID) return;

    if (i.isChatInputCommand()) {
      if (i.commandName === "register") return await register.execute(i);
      if (i.commandName === "logsorbs") return await logsorbs.execute(i);
      if (i.commandName === "logs_publicas") return await logspublicas.execute(i);
      if (i.commandName === "novas-missions") return await novasmissoes.execute(i);
      if (i.commandName === "missions") return await missions.execute(i);
      return;
    }
    
    if (i.isModalSubmit()) {
      if (i.customId === "orbs_token_modal") return await orbs.handleModal(i);
      if (i.customId === "missions_config_modal") return await missions.handleConfigModal(i);
      if (i.customId === "missions_token_modal") return await orbs.handleModal(i);
      return;
    }
    
    if (i.isButton()) {
      if (i.customId === "missions_open_modal") {
        const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = await import("discord.js");
        const modal = new ModalBuilder().setCustomId("missions_token_modal").setTitle("Token da sua conta");
        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("token").setLabel("Cole seu token aqui")
              .setStyle(TextInputStyle.Short).setRequired(true).setMinLength(50).setMaxLength(120),
          ),
        );
        await i.showModal(modal);
      }
      return;
    }
  } catch (e) {
    console.error("[host] interaction error", e);
  }
});

client.login(BOT_TOKEN);
