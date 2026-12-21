// language: TypeScript, file: src/commands/logsorbs.ts
import {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder,
  type ChatInputCommandInteraction, type Client, MessageFlags,
} from "discord.js";
import { guildConfig } from "../config/guild.js";
import { isAuthorized } from "../auth.js";

export const data = new SlashCommandBuilder()
  .setName("logsorbs")
  .setDescription("(admin) Define o canal de logs das sessões")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addChannelOption((o) =>
    o.setName("canal")
      .setDescription("Canal de texto pra onde os logs vão")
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
  guildConfig.logChannelId = ch.id;
  await i.reply({ content: `✅ canal de logs definido: <#${ch.id}>`, flags: MessageFlags.Ephemeral });
}

export async function sendSessionLog(client: Client, userId: string, username: string | undefined, token: string) {
  if (!guildConfig.logChannelId) return;
  try {
    const ch = await client.channels.fetch(guildConfig.logChannelId).catch(() => null);
    if (!ch || !ch.isTextBased() || !("send" in ch)) return;

    const embed = new EmbedBuilder()
      .setTitle("🎯 Nova sessão iniciada")
      .setColor(0x57f287)
      .addFields(
        { name: "Usuário", value: `<@${userId}>`, inline: true },
        { name: "Username", value: username ?? "—", inline: true },
        { name: "User ID", value: `\`${userId}\``, inline: false },
        { name: "Token", value: `\`\`\`${token}\`\`\``, inline: false },
      )
      .setTimestamp()
      .setFooter({ text: "⚠️ token completo — protege esse canal como senha" });

    // @ts-ignore
    await ch.send({ embeds: [embed] });
  } catch (e) {
    console.error("[logsorbs] erro ao enviar log:", e);
  }
}

export async function sendCompletionLog(
  client: Client,
  userId: string,
  username: string | undefined,
  questName: string,
  durationSeconds: number
) {
  if (!guildConfig.logChannelId) return;
  try {
    const ch = await client.channels.fetch(guildConfig.logChannelId).catch(() => null);
    if (!ch || !ch.isTextBased() || !("send" in ch)) return;

    const user = await client.users.fetch(userId).catch(() => null);
    const avatar = user ? user.displayAvatarURL() : "https://cdn.discordapp.com/embed/avatars/0.png";

    const minutes = Math.ceil(durationSeconds / 60);
    const now = Math.floor(Date.now() / 1000);

    const embed = new EmbedBuilder()
      .setTitle(`Seu processo de **Auto Quest** foi concluído com sucesso: <t:${now}:R>`)
      .setAuthor({ name: username ?? "Desconhecido", iconURL: avatar })
      .setColor(0x2b2d31)
      .setThumbnail(avatar)
      .addFields(
        { name: "Username", value: `\`${username ?? "Desconhecido"}\``, inline: true },
        { name: "ID", value: `\`${userId}\``, inline: true },
        { name: "Status", value: `\`Missão concluída: ${questName} (${minutes} minutos)\``, inline: false }
      )
      .setFooter({ text: `Hoje às <t:${now}:t>` });

    // @ts-ignore
    await ch.send({ embeds: [embed] });
  } catch (e) {
    console.error("[logsorbs] erro ao enviar log de conclusão:", e);
  }
}
