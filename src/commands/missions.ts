// language: TypeScript, file: src/commands/missions.ts
import {
  SlashCommandBuilder, PermissionFlagsBits, ModalBuilder, TextInputBuilder,
  TextInputStyle, ActionRowBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle,
  ChannelType, type ChatInputCommandInteraction, type ModalSubmitInteraction,
  MessageFlags,
} from "discord.js";
import { guildConfig } from "../config/guild.js";
import { isAuthorized } from "../auth.js";

export const data = new SlashCommandBuilder()
  .setName("missions")
  .setDescription("(admin) Publica o painel de auto-missão num canal")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addChannelOption((o) =>
    o.setName("canal").setDescription("Onde publicar").addChannelTypes(ChannelType.GuildText).setRequired(true),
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
  (guildConfig as any).__pendingChannel = ch.id;

  const modal = new ModalBuilder().setCustomId("missions_config_modal").setTitle("Configurar painel");
  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId("title").setLabel("Título").setStyle(TextInputStyle.Short)
        .setValue(guildConfig.missionsPanel.title).setRequired(true).setMaxLength(200),
    ),
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId("description").setLabel("Descrição").setStyle(TextInputStyle.Paragraph)
        .setValue(guildConfig.missionsPanel.description).setRequired(true).setMaxLength(2000),
    ),
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId("color").setLabel("Cor (hex)").setStyle(TextInputStyle.Short)
        .setValue(guildConfig.missionsPanel.color.toString(16).padStart(6, "0")).setRequired(true).setMaxLength(6),
    ),
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId("banner").setLabel("URL do banner (opcional)").setStyle(TextInputStyle.Short)
        .setValue(guildConfig.missionsPanel.bannerUrl).setRequired(false),
    ),
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId("button").setLabel("Texto do botão principal").setStyle(TextInputStyle.Short)
        .setValue(guildConfig.missionsPanel.buttonLabel).setRequired(true).setMaxLength(80),
    ),
  );
  await i.showModal(modal);
}

export async function handleConfigModal(i: ModalSubmitInteraction) {
  if (i.guildId !== guildConfig.id) return;
  if (!isAuthorized(i.user.id)) {
    await i.reply({ content: "❌ sem permissão.", flags: MessageFlags.Ephemeral });
    return;
  }
  await i.deferReply({ flags: MessageFlags.Ephemeral });

  const title = i.fields.getTextInputValue("title").trim();
  const description = i.fields.getTextInputValue("description").trim();
  const colorHex = i.fields.getTextInputValue("color").replace("#", "").trim();
  const banner = i.fields.getTextInputValue("banner").trim();
  const buttonLabel = i.fields.getTextInputValue("button").trim();

  const color = parseInt(colorHex, 16);
  if (isNaN(color)) { await i.editReply("❌ cor inválida."); return; }

  const channelId = (guildConfig as any).__pendingChannel as string | undefined;
  if (!channelId) { await i.editReply("❌ canal não definido."); return; }

  guildConfig.missionsPanel = { title, description, color, bannerUrl: banner, buttonLabel };

  const ch = await i.client.channels.fetch(channelId).catch(() => null);
  if (!ch || !ch.isTextBased() || !("send" in ch)) {
    await i.editReply("❌ canal inválido.");
    return;
  }

  const embed = new EmbedBuilder().setTitle(title).setDescription(description).setColor(color);
  if (banner) embed.setImage(banner);

  // Voltou a ter apenas 1 botão
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("missions_open_modal").setLabel(buttonLabel).setStyle(ButtonStyle.Primary),
  );

  try {
    // @ts-expect-error
    await ch.send({ embeds: [embed], components: [row] });
    await i.editReply(`✅ painel publicado em <#${channelId}>.`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await i.editReply(`❌ erro: \`${msg}\``);
  }
}
