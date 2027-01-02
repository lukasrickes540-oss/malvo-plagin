import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

function normalize(data) {
  const reminders = Array.isArray(data?.reminders)
    ? data.reminders
        .filter(item =>
          item &&
          typeof item.id === "string" &&
          typeof item.userId === "string" &&
          typeof item.channelId === "string" &&
          typeof item.text === "string" &&
          Number.isFinite(item.dueAt)
        )
        .map(item => ({
          id: item.id,
          userId: item.userId,
          channelId: item.channelId,
          guildId: typeof item.guildId === "string" ? item.guildId : null,
          username: typeof item.username === "string" ? item.username : "",
          text: item.text,
          dueAt: item.dueAt,
          createdAt: Number.isFinite(item.createdAt) ? item.createdAt : item.dueAt
        }))
    : [];
  return {
    lastReleaseTag: typeof data?.lastReleaseTag === "string" && data.lastReleaseTag ? data.lastReleaseTag : null,
    reminders
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export class JsonStore {
  constructor(file, { logger = console } = {}) {
    this.file = file;
    this.logger = logger;
    this.data = normalize(null);
    this._queue = Promise.resolve();
  }

  async load() {
    try {
      const parsed = JSON.parse(await readFile(this.file, "utf8"));
      this.data = normalize(parsed);
    } catch (error) {
      if (error.code !== "ENOENT") {
        this.logger.warn(`[store] ${this.file} konnte nicht gelesen werden (${error.message}). Starte mit leerem Speicher.`);
      }
      this.data = normalize(null);
      await this.save();
    }
    return this.data;
  }

  save() {
    const snapshot = JSON.stringify(this.data, null, 2);
    const task = this._queue.then(async () => {
      await mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await writeFile(tmp, snapshot, "utf8");
      await rename(tmp, this.file);
    });
    this._queue = task.catch(() => {});
    return task;
  }
}

export { clone, normalize };
