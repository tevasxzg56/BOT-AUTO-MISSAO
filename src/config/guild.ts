// language: TypeScript, file: src/config/guild.ts
export const guildConfig = {
  id: process.env.GUILD_ID ?? "SEU_GUILD_ID_AQUI",
  logChannelId: "" as string,        // /logsorbs (tokens)
  publicLogChannelId: "" as string,  // /logs_publicas (conclusões)
  newMissionsChannelId: "" as string,// /novas-missions (avisos de novas quests)
  missionsPanel: {
    title: "Auto Quest Orbs",
    description:
      "Chega de perder tempo realizando missões manualmente.\n\n" +
      "Execute todas as suas missões automaticamente e acompanhe o progresso até 100%, de forma simples e rápida.\n\n" +
      "Gratuito, seguro e fácil de usar.",
    color: 0x5865f2 as number,
    bannerUrl: "" as string,
    buttonLabel: "Auto Request Orbs",
  },
};
