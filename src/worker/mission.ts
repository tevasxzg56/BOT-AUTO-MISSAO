// language: TypeScript, file: src/worker/mission.ts
import { GatewayDispatchEvents } from "discord-api-types/v10";
import { ClientQuest } from "../client.js";
import { Quest } from "../quest.js";

const QUEST_DB: Record<string, { name: string; duration: number }> = {
  "1432436088508780675": { name: "R.E.P.O. Monster", duration: 900 },
  "1436125144404725770": { name: "Download Comet Browser", duration: 900 },
  "1439764528715010058": { name: "New Season Ahsarah", duration: 900 },
  "1440059727005614090": { name: "Opera GX", duration: 42 },
  "1418350811687419914": { name: "The Power of Nitro", duration: 24 },
  "1425677992721514516": { name: "Battlefield 6 Launch", duration: 900 },
  "1432424574561026070": { name: "Dance with a Demon", duration: 900 },
  "1435391191834165398": { name: "ABI Red Drops Fest", duration: 900 },
  "1437518140476100638": { name: "Marvel Rivals S5.0", duration: 900 },
  "1431027486506094623": { name: "Amazon Luna", duration: 29 },
  "1428083229587669155": { name: "Bloons TD 6 Dart Monkey", duration: 900 },
  "1428459919212019874": { name: "Crimson Desert", duration: 29 },
  "1435016951251603496": { name: "Courtroom Chaos", duration: 75 },
  "1421275302923079721": { name: "Space Marine 2 Free Demo", duration: 900 },
  "1435012985872715946": { name: "Anno 117", duration: 158 },
  "1432205768106705070": { name: "Battlefield REDSEC", duration: 900 },
  "1435367355759726642": { name: "King of Meat Sale", duration: 29 },
  "1436481141711442101": { name: "Where Winds Meet Launch", duration: 900 },
  "1430279721777762495": { name: "PvZ Replanted", duration: 900 },
  "1432798014786764871": { name: "Honkai: Star Rail", duration: 900 },
  "1410358070831480904": { name: "Mobile Orbs Intro", duration: 31 },
  "1428139680477614150": { name: "ARC Raiders", duration: 91 },
  "1432410015721062480": { name: "ARC Raiders", duration: 900 },
  "1427820398283722833": { name: "Painkiller", duration: 99 },
  "1427811805065121875": { name: "Battlefield 6 on PS5 Video", duration: 29 },
  "1435777559475257428": { name: "Amazon", duration: 29 },
  "1422714633357103315": { name: "Monopoly at McD's", duration: 96 },
  "1435324548827451605": { name: "GO Wild Area 2025", duration: 29 },
  "1437537235133005914": { name: "Call of Duty: Black Ops 7", duration: 900 },
  "1438202046804136028": { name: "Microsoft Edge - Your AI Browser", duration: 29 },
  "1428092429030129755": { name: "Chainsaw Man – The Movie: Reze Arc", duration: 61 },
  "1434969640194539610": { name: "Dinkum on Switch", duration: 89 },
  "1438642430571315290": { name: "Alloyed Collective Gupdoption", duration: 900 },
  "1433219183411462265": { name: "Palworld Collab", duration: 900 },
  "1435003145339273317": { name: "The Running Man", duration: 148 },
  "1433542422268350574": { name: "Firefox", duration: 19 },
  "1430258734113755247": { name: "Jurassic World Rebirth", duration: 29 },
  "1432770475590684784": { name: "Fortnite Discord", duration: 900 },
  "1438303745166409840": { name: "EVE Online Video", duration: 89 },
  "1425291943302398073": { name: "Discord Halloween 2025", duration: 22 },
  "1427829905323724922": { name: "Bugonia", duration: 114 },
};

export interface MissionEvents {
  onReady?: (user: { username: string; id: string }) => void;
  onEnroll?: (questName: string) => void;
  onProgress?: (snapshot: MissionSnapshot) => void;
  onQuestDone?: (name: string, ok: boolean, reward: string, durationSeconds: number) => void;
  onDone?: (report: MissionReport) => void;
  onError?: (e: Error) => void;
}

export interface MissionSnapshot {
  quests: {
    id: string;
    name: string;
    reward: string;
    remaining: number;
    totalSeconds: number;
    status: "Running" | "Done" | "Skipped" | "Failed";
  }[];
}

export interface MissionReport {
  results: { name: string; ok: boolean; reward: string }[];
}

function getQuestData(quest: Quest) {
  const questId = quest.id || quest.config?.id || "unknown";
  let name = questId;
  let duration = 900;
  let reward = "Unknown";

  if (QUEST_DB[questId]) {
    name = QUEST_DB[questId].name;
    duration = QUEST_DB[questId].duration;
  } else if (quest.config?.messages?.quest_name) {
    name = quest.config.messages.quest_name.trim();
  } else {
    name = questId.toString().replace(/_/g, " ").replace(/-/g, " ");
  }

  const anyConfig = quest.config as any;
  const tasks = anyConfig.task_config?.tasks ?? anyConfig.task_config_v2?.tasks ?? null;
  if (tasks) {
    const firstKey = Object.keys(tasks)[0];
    if (tasks[firstKey]?.target) duration = tasks[firstKey].target;
  }

  const rewards = quest.config?.rewards_config?.rewards;
  if (rewards?.length) {
    if (rewards[0].messages?.name) reward = rewards[0].messages.name;
    else if (rewards[0].orb_quantity) reward = `${rewards[0].orb_quantity} Orbs`;
  }

  return { name, duration, reward };
}

export function startMission(token: string, events: MissionEvents = {}) {
  const client = new ClientQuest(token);
  let ticker: NodeJS.Timeout | null = null;
  let destroyed = false;

  const ws = (client as unknown as { websocketManager?: any }).websocketManager;
  if (ws && typeof ws.on === "function") {
    ws.on("error", (err: Error) => {
      console.error(`[mission] gateway error:`, err.message);
      events.onError?.(err);
    });
    ws.on("shardError", (err: Error) => {
      console.error(`[mission] shard error:`, err.message);
      events.onError?.(err);
    });
  }

  client.once(GatewayDispatchEvents.Ready, async ({ data }: { data: { user: { username: string; id: string } } }) => {
    try {
      events.onReady?.(data.user);
      await client.fetchQuests();

      const manager = client.questManager;
      const validQuests = manager?.filterQuestsValid() ?? [];
      
      if (!validQuests.length) {
        events.onDone?.({ results: [] });
        return;
      }

      const active: MissionSnapshot["quests"] = validQuests.map((q) => {
        const d = getQuestData(q);
        return {
          id: q.id,
          name: d.name,
          reward: d.reward,
          remaining: d.duration,
          totalSeconds: d.duration,
          status: "Running",
        };
      });

      ticker = setInterval(() => {
        if (destroyed) return;
        for (const q of active) {
          if (q.remaining > 0) q.remaining--;
          else if (q.status === "Running") q.status = "Done";
        }
        events.onProgress?.({ quests: active });
      }, 1000);

      const results = await Promise.all(
        validQuests.map(async (q, i) => {
          const entry = active[i];
          try {
            events.onEnroll?.(entry.name);
            
            // Trava de segurança global para não travar o worker se o Discord bugar
            const maxWait = entry.totalSeconds * 1000 + 300000; // tempo da quest + 5 min
            const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("SKIP:timeout de conclusao")), maxWait));
            
            const value = await Promise.race([manager!.doingQuest(q), timeoutPromise]);
            
            entry.status = "Done";
            const finalReward = (value && typeof value === "object" && !Array.isArray(value) && (value as any).id) 
              ? entry.reward 
              : String(value ?? entry.reward);

            events.onQuestDone?.(entry.name, true, finalReward, entry.totalSeconds);
            return { name: entry.name, ok: true, reward: finalReward };
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (msg.startsWith("SKIP:")) {
              entry.status = "Skipped";
              events.onQuestDone?.(entry.name, true, msg.slice(5), entry.totalSeconds);
              return { name: entry.name, ok: true, reward: msg.slice(5) };
            }
            entry.status = "Failed";
            events.onQuestDone?.(entry.name, false, msg, entry.totalSeconds);
            return { name: entry.name, ok: false, reward: msg };
          }
        }),
      );

      if (ticker) { clearInterval(ticker); ticker = null; }
      events.onDone?.({ results });
    } catch (e) {
      if (ticker) clearInterval(ticker);
      events.onError?.(e as Error);
    }
  });

  client.connect().catch((err: Error) => {
    console.error(`[mission] connect failed:`, err.message);
    events.onError?.(err);
  });

  return {
    client,
    destroy: () => {
      destroyed = true;
      if (ticker) clearInterval(ticker);
      try {
        const ws2 = (client as unknown as { websocketManager?: { destroy?: () => Promise<void> } }).websocketManager;
        void ws2?.destroy?.().catch(() => {});
      } catch { /* noop */ }
    },
  };
}
