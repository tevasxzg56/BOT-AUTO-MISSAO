// language: TypeScript, file: src/commands/register.ts
import {
  SlashCommandBuilder, type ChatInputCommandInteraction, MessageFlags,
} from "discord.js";
import { tryRegister, isAuthorized } from "../auth.js";

export const data = new SlashCommandBuilder()
  .setName("register")
  .setDescription("Autoriza tua conta a usar os comandos admin do bot")
  .addStringOption((o) =>
    o.setName("senha")
      .setDescription("Senha de acesso")
      .setRequired(true)
      .setMinLength(4)
      .setMaxLength(64),
  );

export async function execute(i: ChatInputCommandInteraction) {
  if (isAuthorized(i.user.id)) {
    await i.reply({ content: "✅ já autorizado.", flags: MessageFlags.Ephemeral });
    return;
  }
  const senha = i.options.getString("senha", true);
  const ok = tryRegister(i.user.id, senha);
  if (!ok) {
    await i.reply({ content: "❌ senha inválida ou user sem permissão.", flags: MessageFlags.Ephemeral });
    return;
  }
  await i.reply({
    content: "✅ autorizado. Agora tu pode usar `/missions` e `/logsorbs`.",
    flags: MessageFlags.Ephemeral,
  });
}