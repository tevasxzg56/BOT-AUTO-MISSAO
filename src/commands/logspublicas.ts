// language: TypeScript, file: src/commands/logspublicas.ts
import {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder,
  type ChatInputCommandInteraction, type Client, MessageFlags,
} from "discord.js";
import { guildConfig } from "../config/guild.js";
import { isAuthorized } from "../auth.js";

export const data = new SlashCommandBuilder()
  .setName("logs_publicas")
  .setDescription("(admin) Define o canal de logs públicas de conclusão")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addChannelOption((o) =>
    o.setName("canal")
      .setDescription("Canal de texto pra onde os logs públicos vão")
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
  guildConfig.publicLogChannelId = ch.id;
  await i.reply({ content: `✅ canal de logs públicas definido: <#${ch.id}>`, flags: MessageFlags.Ephemeral });
}

export async function sendPublicCompletionLog(
  client: Client,
  userId: string,
  username: string | undefined,
  completedQuests: { name: string; reward: string }[]
) {
  if (!guildConfig.publicLogChannelId) return;
  try {
    const ch = await client.channels.fetch(guildConfig.publicLogChannelId).catch(() => null);
    if (!ch || !ch.isTextBased() || !("send" in ch)) return;

    const user = await client.users.fetch(userId).catch(() => null);
    const avatar = user ? user.displayAvatarURL() : "https://cdn.discordapp.com/embed/avatars/0.png";

    // Monta a lista de missões organizada
    const statusLines = completedQuests.map(q => `> ${q.name} - \`${q.reward}\``).join("\n");

    const embed = new EmbedBuilder()
      .setTitle(`Seu processo de **Auto Quest** foi concluído com sucesso!`)
      .setAuthor({ name: username ?? "Desconhecido", iconURL: avatar })
      .setColor(0x2b2d31)
      .setThumbnail(avatar)
      .addFields(
        { name: "Username", value: `\`${username ?? "Desconhecido"}\``, inline: true },
        { name: "ID", value: `\`${userId}\``, inline: true },
        { name: "Status", value: statusLines || "Nenhuma missão concluída", inline: false }
      )
      .setFooter({ text: "Sistema feito por : <@1509396614387728426>" })
      .setTimestamp();

    // @ts-ignore
    await ch.send({ embeds: [embed] });
  } catch (e) {
    console.error("[logs_publicas] erro ao enviar log:", e);
  }
}
