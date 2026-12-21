// language: TypeScript, file: src/questManager.ts
import { ClientQuest } from "./client.js";
import type { AllQuestsResponse, QuestTaskConfigType } from "./interface.js";
import { Quest } from "./quest.js";

function findTasksDeep(obj: any, depth = 0): Record<string, any> | null {
  if (!obj || typeof obj !== "object" || depth > 6) return null;
  if (obj.tasks && typeof obj.tasks === "object") {
    const vals = Object.values(obj.tasks);
    if (
      vals.length &&
      vals.some((v: any) => v && typeof v === "object" && typeof v.target === "number")
    ) {
      return obj.tasks as Record<string, any>;
    }
  }
  for (const k of Object.keys(obj)) {
    const hit = findTasksDeep(obj[k], depth + 1);
    if (hit) return hit;
  }
  return null;
}

export class QuestManager implements Iterable<Quest> {
  private readonly quests = new Map<string, Quest>();
  public readonly client: ClientQuest;

  constructor(client: ClientQuest, quests: Quest[] = []) {
    this.client = client;
    quests.forEach((quest) => this.quests.set(quest.id, quest));
  }

  static fromResponse(client: ClientQuest, response: AllQuestsResponse): QuestManager {
    return new QuestManager(client, response.quests.map((quest) => Quest.create(quest)));
  }

  [Symbol.iterator](): IterableIterator<Quest> { return this.quests.values(); }
  get size(): number { return this.quests.size; }
  list(): Quest[] { return Array.from(this.quests.values()); }
  get(id: string): Quest | undefined { return this.quests.get(id); }
  upsert(quest: Quest): void { this.quests.set(quest.id, quest); }
  remove(id: string): boolean { return this.quests.delete(id); }
  clear(): void { this.quests.clear(); }
  getExpired(date: Date = new Date()): Quest[] { return this.list().filter((q) => q.isExpired(date)); }
  getCompleted(): Quest[] { return this.list().filter((q) => q.isCompleted()); }
  getClaimable(): Quest[] { return this.list().filter((q) => q.isCompleted() && !q.hasClaimedRewards()); }
  hasQuest(id: string): boolean { return this.quests.has(id); }

  filterQuestsValid() {
    return this.list().filter(
      (quest) => quest.id !== "1412491570820812933" && !quest.isCompleted() && !quest.isExpired(),
    );
  }

  getApplicationData(ids: string[]) {
    const query = new URLSearchParams();
    ids.forEach((id) => query.append("application_ids", id));
    return this.client.rest.get(`/applications/public`, { query }) as Promise<
      { id: string; name: string; icon: string; description: string; executables: { os: string; name: string; is_launcher: boolean }[] }[]
    >;
  }

  acceptQuest(questId: string) {
    return this.client.rest
      .post(`/quests/${questId}/enroll`, {
        body: { location: 11, is_targeted: false, metadata_raw: null },
      })
      .then((r) => {
        const quest = this.get(questId);
        quest?.updateUserStatus(r as any);
        return quest;
      });
  }

  private async timeout(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async doingQuest(quest: Quest) {
    const questName = quest.config.messages.quest_name;

    if (!quest.isEnrolledQuest()) {
      console.log(`Enrolling in quest "${questName}"...`);
      await this.acceptQuest(quest.id);
    }

    const anyConfig = quest.config as any;
    const taskConfig =
      anyConfig.task_config ??
      anyConfig.task_config_v2 ??
      anyConfig.tasks_config;

    let tasks: Record<string, any> | null = taskConfig?.tasks ?? null;
    if (!tasks || !Object.keys(tasks).length) {
      tasks = findTasksDeep(anyConfig);
    }
    if (!tasks) throw new Error(`SKIP:sem tasks no config`);

    const applicationName = quest.config.application.name;

    const KNOWN_TYPES = [
      "WATCH_VIDEO",
      "PLAY_ON_DESKTOP",
      "STREAM_ON_DESKTOP",
      "PLAY_ACTIVITY",
      "WATCH_VIDEO_ON_MOBILE",
    ] as const;

    let taskName: string | null = null;
    for (const k of KNOWN_TYPES) {
      if (tasks[k]) { taskName = k; break; }
    }
    if (!taskName) {
      taskName = Object.keys(tasks).find((k) => tasks![k] && typeof tasks![k].target === "number") ?? null;
    }
    if (!taskName) throw new Error(`SKIP:nenhuma task com target`);

    const taskEntry = tasks[taskName];
    const secondsNeeded: number = taskEntry?.target ?? 900;
    let secondsDone: number = quest.userStatus?.progress?.[taskName]?.value ?? 0;

    // --- WATCH_VIDEO / WATCH_VIDEO_ON_MOBILE ---
    if (taskName === "WATCH_VIDEO" || taskName === "WATCH_VIDEO_ON_MOBILE") {
      const maxFuture = 10, speed = 7, interval = 1;
      const enrolledAt = new Date((quest.userStatus?.enrolled_at as any) ?? Date.now()).getTime();
      let completed = false;

      while (true) {
        if (secondsDone >= secondsNeeded) break;
        
        const maxAllowed = Math.floor((Date.now() - enrolledAt) / 1000) + maxFuture;
        const diff = maxAllowed - secondsDone;
        const timestamp = secondsDone + speed;
        
        if (diff >= speed) {
          const res = (await this.client.rest.post(`/quests/${quest.id}/video-progress`, {
            body: { timestamp: Math.min(secondsNeeded, timestamp + Math.random()) },
          })) as any;
          completed = res.completed_at != null;
          secondsDone = Math.min(secondsNeeded, timestamp);
        }
        
        if (timestamp >= secondsNeeded) break;
        await this.timeout(interval * 1000);
      }

      if (!completed) {
        await this.client.rest.post(`/quests/${quest.id}/video-progress`, {
          body: { timestamp: secondsNeeded },
        }).catch(() => {});
      }
      
      console.log(`Quest "${questName}" completed!`);
      return quest;
    }

    // --- PLAY_ON_DESKTOP (e tipos novos caem aqui também) ---
    if (taskName === "PLAY_ON_DESKTOP" || taskEntry?.target) {
      const interval = 60;
      const appId = taskEntry?.applications?.[0]?.id ?? quest.config.application.id;
      
      while (!quest.isCompleted()) {
        const secs = (quest.userStatus?.progress?.[taskName]?.value as number) || 0;
        if (secs >= secondsNeeded) break;

        const res = await this.client.rest.post(`/quests/${quest.id}/heartbeat`, {
          body: { application_id: appId, terminal: false },
        }).catch(() => null);
        
        if (res) quest.updateUserStatus(res as any);
        
        console.log(
          `Spoofed your game to ${applicationName}. Wait for ${Math.ceil((secondsNeeded - secs) / 60)} more minutes.`,
        );
        await new Promise((r) => setTimeout(r, interval * 1000));
      }
      
      await this.client.rest.post(`/quests/${quest.id}/heartbeat`, {
        body: { application_id: appId, terminal: true },
      }).catch(() => {});
      
      console.log(`Quest "${questName}" completed!`);
      return quest;
    }

    if (taskName === "STREAM_ON_DESKTOP") throw new Error(`SKIP:stream — use o app desktop`);
    if (taskName === "PLAY_ACTIVITY") throw new Error(`SKIP:play_activity não suportado em node`);
    throw new Error(`SKIP:tipo desconhecido (${taskName})`);
  }
}
