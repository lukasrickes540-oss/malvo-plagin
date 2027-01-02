import { randomUUID } from "node:crypto";
import { formatDate } from "./format.js";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const MIN_REMINDER_MS = 10 * SECOND;
export const MAX_REMINDER_MS = 30 * DAY;

const UNIT_FACTORS = {
  s: SECOND,
  sek: SECOND,
  sekunde: SECOND,
  sekunden: SECOND,
  m: MINUTE,
  min: MINUTE,
  minute: MINUTE,
  minuten: MINUTE,
  h: HOUR,
  std: HOUR,
  stunde: HOUR,
  stunden: HOUR,
  d: DAY,
  t: DAY,
  tag: DAY,
  tage: DAY,
  tagen: DAY,
  w: 7 * DAY,
  woche: 7 * DAY,
  wochen: 7 * DAY
};

const DURATION_TOKEN = /(\d+)([a-zäöü]+)/y;

/**
 * Parses durations like "10m", "1h30m", "2h", "1t", "2 Tage" or "1 Stunde 30 Minuten".
 * Returns milliseconds or null when the input is invalid.
 */
export function parseDuration(input) {
  if (typeof input !== "string") return null;
  const text = input.trim().toLowerCase().replace(/\s+/g, "");
  if (!text) return null;
  let total = 0;
  let pos = 0;
  while (pos < text.length) {
    DURATION_TOKEN.lastIndex = pos;
    const match = DURATION_TOKEN.exec(text);
    if (!match) return null;
    const amount = Number(match[1]);
    const factor = UNIT_FACTORS[match[2]];
    if (!factor || !Number.isFinite(amount) || amount <= 0) return null;
    total += amount * factor;
    pos = DURATION_TOKEN.lastIndex;
  }
  return total > 0 ? total : null;
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "0 Min.";
  const parts = [];
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  const seconds = Math.floor((ms % MINUTE) / SECOND);
  if (days) parts.push(`${days} ${days === 1 ? "Tag" : "Tage"}`);
  if (hours) parts.push(`${hours} Std.`);
  if (minutes) parts.push(`${minutes} Min.`);
  if (seconds && !days && !hours) parts.push(`${seconds} Sek.`);
  return parts.join(" ") || "0 Min.";
}

export class ReminderService {
  constructor({ store, api, timezone = "Europe/Berlin", now = () => Date.now(), logger = console, tickMs = 1000 } = {}) {
    this.store = store;
    this.api = api;
    this.timezone = timezone;
    this.now = now;
    this.logger = logger;
    this.tickMs = tickMs;
    this.timer = null;
    this.running = false;
    this.attempts = new Map();
    this.lastAttempt = new Map();
  }

  get reminders() {
    return this.store.data.reminders;
  }

  async add({ userId, channelId, guildId = null, username = "", text, durationMs }) {
    if (!userId || !channelId) throw new Error("Erinnerung benötigt userId und channelId.");
    const createdAt = this.now();
    const reminder = {
      id: randomUUID(),
      userId,
      channelId,
      guildId,
      username,
      text,
      createdAt,
      dueAt: createdAt + durationMs
    };
    this.store.data.reminders.push(reminder);
    await this.store.save();
    return reminder;
  }

  async remove(id) {
    const before = this.store.data.reminders.length;
    this.store.data.reminders = this.store.data.reminders.filter(item => item.id !== id);
    this.attempts.delete(id);
    this.lastAttempt.delete(id);
    if (this.store.data.reminders.length !== before) await this.store.save();
  }

  description(reminder) {
    return `Erinnerung am ${formatDate(reminder.dueAt, this.timezone)}: ${reminder.text}`;
  }

  async deliver(reminder) {
    const payload = { content: `⏰ **Erinnerung:** ${reminder.text}` };
    try {
      await this.api.sendPrivateMessage(reminder.channelId, reminder.userId, payload, {
        idempotencyKey: `reminder:${reminder.id}`
      });
      return true;
    } catch (error) {
      this.logger.warn(`[reminder] Private Erinnerung ${reminder.id} fehlgeschlagen: ${error.message}`);
    }

    const mention = reminder.username ? `@${reminder.username}` : "du";
    try {
      await this.api.sendMessage(
        reminder.channelId,
        { content: `⏰ Erinnerung für ${mention}: ${reminder.text}` },
        { idempotencyKey: `reminder-fallback:${reminder.id}` }
      );
      return true;
    } catch (error) {
      this.logger.error(`[reminder] Erinnerung ${reminder.id} konnte nicht zugestellt werden: ${error.message}`);
      return false;
    }
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const now = this.now();
      const due = this.reminders
        .filter(reminder => reminder.dueAt <= now)
        .sort((a, b) => a.dueAt - b.dueAt);
      for (const reminder of due) {
        const last = this.lastAttempt.get(reminder.id) || 0;
        if (now - last < 5000) continue;
        this.lastAttempt.set(reminder.id, now);
        const ok = await this.deliver(reminder);
        if (ok) {
          await this.remove(reminder.id);
          continue;
        }
        const attempts = (this.attempts.get(reminder.id) || 0) + 1;
        this.attempts.set(reminder.id, attempts);
        if (attempts >= 5) {
          this.logger.error(`[reminder] Erinnerung ${reminder.id} nach ${attempts} Versuchen aufgegeben.`);
          await this.remove(reminder.id);
        }
      }
    } finally {
      this.running = false;
    }
  }

  start() {
    if (this.timer) return this;
    this.timer = setInterval(() => {
      this.tick().catch(error => this.logger.error("[reminder] Tick fehlgeschlagen:", error));
    }, this.tickMs);
    this.timer.unref?.();
    return this;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
