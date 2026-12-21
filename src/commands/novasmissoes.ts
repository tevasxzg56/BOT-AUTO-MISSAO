// language: TypeScript, file: src/commands/novasmissoes.ts
import {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType,
  type ChatInputCommandInteraction, MessageFlags,
} from "discord.js";
import { guildConfig } from "../config/guild.js";
import { isAuthorized } from "../auth.js";

export const data = new SlashCommandBuilder()
  .setName("novas-missions")
  .setDescription("(admin) Define o canal de notificações de novas missões")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addChannelOption((o) =>
    o.setName("canal")
      .setDescription("Canal de texto pra onde as notificações vão")
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(true),
  );

export async function execute(i: ChatInputCommandInteraction) {
  if (i.guildId !== guildConfig.id) return;
  if (!isAuthorized(i.user.id)) {
    await i.reply({ content: "❌ faz `/register` primeiro.", flags: MessageFlags.Ephemeral });
    return;
  }
  if (!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await i.reply({ content: "❌ só admin.", flags: MessageFlags.Ephemeral });
    return;
  }
  const ch = i.options.getChannel("canal", true);
  guildConfig.newMissionsChannelId = ch.id;
  await i.reply({ content: `✅ canal de novas missões definido: <#${ch.id}>`, flags: MessageFlags.Ephemeral });
}