import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { ReminderService } from "../lib/reminders.js";
import { createReleaseWatcher } from "../lib/release-watcher.js";
import { JsonStore } from "../lib/store.js";

const silentLogger = { log() {}, warn() {}, error() {} };

async function makeStore() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "malvocord-store-"));
  const store = new JsonStore(path.join(dir, "state.json"), { logger: silentLogger });
  await store.load();
  return {
    store,
    cleanup: () => rm(dir, { recursive: true, force: true })
  };
}

test("ReminderService delivers due reminders as private messages and removes them", async () => {
  const { store, cleanup } = await makeStore();
  try {
    let now = 1_000_000;
    const calls = [];
    const api = {
      async sendPrivateMessage(channelId, userId, payload, options) {
        calls.push({ channelId, userId, payload, options });
        return { id: "m1" };
      },
      async sendMessage() {
        throw new Error("should not be called");
      }
    };
    const service = new ReminderService({ store, api, now: () => now, logger: silentLogger });

    const reminder = await service.add({
      userId: "u1",
      channelId: "c1",
      guildId: "g1",
      username: "luk",
      text: "Pizza essen",
      durationMs: 60_000
    });
    assert.equal(store.data.reminders.length, 1);

    await service.tick();
    assert.equal(calls.length, 0);

    now += 60_000;
    await service.tick();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].userId, "u1");
    assert.equal(calls[0].channelId, "c1");
    assert.match(calls[0].payload.content, /Pizza essen/);
    assert.equal(calls[0].options.idempotencyKey, `reminder:${reminder.id}`);
    assert.equal(store.data.reminders.length, 0);
  } finally {
    await cleanup();
  }
});

test("ReminderService falls back to a channel message when the private message fails", async () => {
  const { store, cleanup } = await makeStore();
  try {
    let now = 5_000;
    const calls = [];
    const api = {
      async sendPrivateMessage() {
        throw new Error("DM blockiert");
      },
      async sendMessage(channelId, payload, options) {
        calls.push({ channelId, payload, options });
        return { id: "m2" };
      }
    };
    const service = new ReminderService({ store, api, now: () => now, logger: silentLogger });
    const reminder = await service.add({
      userId: "u1",
      channelId: "c1",
      username: "luk",
      text: "Müll rausbringen",
      durationMs: 1000
    });

    now += 1000;
    await service.tick();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].channelId, "c1");
    assert.match(calls[0].payload.content, /@luk/);
    assert.match(calls[0].payload.content, /Müll rausbringen/);
    assert.equal(calls[0].options.idempotencyKey, `reminder-fallback:${reminder.id}`);
    assert.equal(store.data.reminders.length, 0);
  } finally {
    await cleanup();
  }
});

test("ReminderService gives up after repeated delivery failures", async () => {
  const { store, cleanup } = await makeStore();
  try {
    let now = 10_000;
    const api = {
      async sendPrivateMessage() {
        throw new Error("offline");
      },
      async sendMessage() {
        throw new Error("offline");
      }
    };
    const service = new ReminderService({ store, api, now: () => now, logger: silentLogger });
    await service.add({ userId: "u1", channelId: "c1", text: "Test", durationMs: 1000 });

    for (let attempt = 0; attempt < 5; attempt++) {
      now += 6000;
      await service.tick();
    }
    assert.equal(store.data.reminders.length, 0);
  } finally {
    await cleanup();
  }
});

test("ReminderService throttles retries to once every five seconds", async () => {
  const { store, cleanup } = await makeStore();
  try {
    let now = 10_000;
    let deliveryAttempts = 0;
    const api = {
      async sendPrivateMessage() {
        deliveryAttempts++;
        throw new Error("offline");
      },
      async sendMessage() {
        deliveryAttempts++;
        throw new Error("offline");
      }
    };
    const service = new ReminderService({ store, api, now: () => now, logger: silentLogger });
    await service.add({ userId: "u1", channelId: "c1", text: "Test", durationMs: 1000 });

    now += 1000;
    await service.tick();
    assert.equal(deliveryAttempts, 2);
    now += 2000;
    await service.tick();
    assert.equal(deliveryAttempts, 2);
    now += 3000;
    await service.tick();
    assert.equal(deliveryAttempts, 4);
  } finally {
    await cleanup();
  }
});

test("release watcher stores a baseline on first run without announcing", async () => {
  const { store, cleanup } = await makeStore();
  try {
    let sent = 0;
    const api = { async sendMessage() { sent++; } };
    const releases = {
      async fetchLatest() {
        return { tag: "v0.3.0", name: "MalvoCord v0.3.0", body: "", url: "https://example.com/r", publishedAt: "2027-01-02T07:11:46Z", installer: null };
      }
    };
    const config = { announceChannelId: "c1", announceOnFirstRun: false, timezone: "Europe/Berlin", releaseCheckMinutes: 10 };
    const watcher = createReleaseWatcher({ api, releases, store, config, logger: silentLogger });

    const result = await watcher.checkNow();
    assert.equal(result.baseline, true);
    assert.equal(result.announced, false);
    assert.equal(store.data.lastReleaseTag, "v0.3.0");
    assert.equal(sent, 0);

    const again = await watcher.checkNow();
    assert.equal(again.announced, false);
    assert.equal(sent, 0);
  } finally {
    await cleanup();
  }
});

test("release watcher announces a new release once", async () => {
  const { store, cleanup } = await makeStore();
  try {
    const messages = [];
    const api = {
      async sendMessage(channelId, payload, options) {
        messages.push({ channelId, payload, options });
        return { id: "m1" };
      }
    };
    let release = { tag: "v0.3.0", name: "MalvoCord v0.3.0", body: "", url: "https://example.com/r", publishedAt: "2027-01-02T07:11:46Z", installer: null };
    const releases = { async fetchLatest() { return release; } };
    const config = { announceChannelId: "c1", announceOnFirstRun: false, timezone: "Europe/Berlin", releaseCheckMinutes: 10 };
    const watcher = createReleaseWatcher({ api, releases, store, config, logger: silentLogger });

    await watcher.checkNow();
    release = { ...release, tag: "v0.4.0", name: "MalvoCord v0.4.0" };
    const result = await watcher.checkNow();

    assert.equal(result.announced, true);
    assert.equal(messages.length, 1);
    assert.equal(messages[0].channelId, "c1");
    assert.match(messages[0].payload.content, /v0\.4\.0/);
    assert.equal(messages[0].payload.embeds[0].title, "MalvoCord v0.4.0");
    assert.equal(messages[0].options.idempotencyKey, "release:v0.4.0");
    assert.equal(store.data.lastReleaseTag, "v0.4.0");

    const duplicate = await watcher.checkNow();
    assert.equal(duplicate.announced, false);
    assert.equal(messages.length, 1);
  } finally {
    await cleanup();
  }
});

test("release watcher skips announcement without a channel and announces on first run when enabled", async () => {
  const { store, cleanup } = await makeStore();
  try {
    const messages = [];
    const api = { async sendMessage(channelId, payload, options) { messages.push({ channelId, payload, options }); } };
    const release = { tag: "v1.0.0", name: "MalvoCord v1.0.0", body: "", url: "https://example.com/r", publishedAt: "2027-01-02T07:11:46Z", installer: null };
    const releases = { async fetchLatest() { return release; } };

    store.data.lastReleaseTag = "v0.9.0";
    const noChannel = createReleaseWatcher({
      api,
      releases,
      store,
      config: { announceChannelId: "", announceOnFirstRun: false, timezone: "Europe/Berlin", releaseCheckMinutes: 10 },
      logger: silentLogger
    });
    const skipped = await noChannel.checkNow();
    assert.equal(skipped.missingChannel, true);
    assert.equal(store.data.lastReleaseTag, "v1.0.0");
    assert.equal(messages.length, 0);

    const fresh = await makeStore();
    try {
      const firstRun = createReleaseWatcher({
        api,
        releases,
        store: fresh.store,
        config: { announceChannelId: "c9", announceOnFirstRun: true, timezone: "Europe/Berlin", releaseCheckMinutes: 10 },
        logger: silentLogger
      });
      const announced = await firstRun.checkNow();
      assert.equal(announced.announced, true);
      assert.equal(messages.length, 1);
      assert.equal(messages[0].channelId, "c9");
    } finally {
      await fresh.cleanup();
    }
  } finally {
    await cleanup();
  }
});
