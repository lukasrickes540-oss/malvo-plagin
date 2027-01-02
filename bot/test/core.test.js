import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { MalvoApi, MalvoApiError, sanitizeIdempotencyKey } from "../lib/api.js";
import { loadConfig } from "../lib/config.js";
import {
  BRAND_COLOR,
  REPO_URL,
  buildHelpEmbed,
  buildMalvoCordEmbed,
  buildReleaseEmbed,
  formatDate,
  formatUptime,
  truncate
} from "../lib/format.js";
import { createReleaseProvider, normalizeRelease } from "../lib/github.js";
import { formatDuration, parseDuration } from "../lib/reminders.js";
import { JsonStore } from "../lib/store.js";

const silentLogger = { log() {}, warn() {}, error() {} };

async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "malvocord-bot-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("parseDuration understands common German and short units", () => {
  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  assert.equal(parseDuration("10m"), 10 * MINUTE);
  assert.equal(parseDuration("1h30m"), HOUR + 30 * MINUTE);
  assert.equal(parseDuration("2 Stunden"), 2 * HOUR);
  assert.equal(parseDuration("1 std 30 min"), HOUR + 30 * MINUTE);
  assert.equal(parseDuration("1 Tag"), DAY);
  assert.equal(parseDuration("2 tage"), 2 * DAY);
  assert.equal(parseDuration("2w"), 14 * DAY);
  assert.equal(parseDuration("3 Wochen"), 21 * DAY);
  assert.equal(parseDuration("45 Sekunden"), 45 * SECOND);
  assert.equal(parseDuration("15s"), 15 * SECOND);
  assert.equal(parseDuration(" 1H 30M "), HOUR + 30 * MINUTE);
});

test("parseDuration rejects invalid input", () => {
  for (const input of ["", "   ", "abc", "10x", "10", "m", "0m", "-5m", "1,5h", "1h foo", "1h-30m", null, undefined, 42]) {
    assert.equal(parseDuration(input), null, `expected null for ${JSON.stringify(input)}`);
  }
});

test("formatDuration and formatUptime produce readable German output", () => {
  assert.equal(formatDuration(0), "0 Min.");
  assert.equal(formatDuration(10_000), "10 Sek.");
  assert.equal(formatDuration(90 * 60 * 1000), "1 Std. 30 Min.");
  assert.equal(formatDuration(26 * 60 * 60 * 1000), "1 Tag 2 Std.");
  assert.equal(formatUptime(0), "< 1 Min.");
  assert.equal(formatUptime(90061), "1 Tag 1 Std. 1 Min.");
});

test("truncate and formatDate handle edge cases", () => {
  assert.equal(truncate("kurz", 10), "kurz");
  assert.equal(truncate("0123456789", 5), "0123…");
  assert.equal(formatDate("invalid"), "Unbekannt");
  assert.match(formatDate("2027-01-02T07:11:46Z", "Europe/Berlin"), /02\.01\.2027/);
});

test("embeds contain the expected content", () => {
  const help = buildHelpEmbed();
  assert.equal(help.title, "MalvoCord Bot");
  assert.ok(help.fields.some(field => field.value.includes("/umfrage")));
  assert.ok(help.fields.at(-1).value.includes(REPO_URL));

  const release = normalizeRelease({
    tag_name: "v0.4.0",
    name: "MalvoCord v0.4.0",
    html_url: "https://github.com/lukasrickes540-oss/malvo-plagin/releases/tag/v0.4.0",
    body: "Neue Funktionen",
    published_at: "2027-02-01T10:00:00Z",
    assets: [
      { name: "latest.yml", browser_download_url: "https://example.com/latest.yml", size: 100 },
      { name: "MalvoCord-Setup-0.4.0.exe", browser_download_url: "https://example.com/setup.exe", size: 999 }
    ]
  });
  const releaseEmbed = buildReleaseEmbed(release, { timeZone: "Europe/Berlin" });
  assert.equal(releaseEmbed.title, "MalvoCord v0.4.0");
  assert.equal(releaseEmbed.color, BRAND_COLOR);
  assert.match(releaseEmbed.description, /Neue Funktionen/);
  assert.ok(releaseEmbed.fields.some(field => field.value.includes("MalvoCord-Setup-0.4.0.exe")));
  assert.equal(releaseEmbed.timestamp, "2027-02-01T10:00:00.000Z");

  const info = buildMalvoCordEmbed(release, { timeZone: "Europe/Berlin" });
  assert.equal(info.title, "MalvoCord");
  assert.ok(info.fields.some(field => field.value.includes("v0.4.0")));

  const infoWithout = buildMalvoCordEmbed(null);
  assert.ok(infoWithout.fields.some(field => field.value.includes("/releases")));
});

test("normalizeRelease tolerates missing fields", () => {
  assert.equal(normalizeRelease(null), null);
  assert.equal(normalizeRelease({}), null);
  const minimal = normalizeRelease({ tag_name: " v1.0.0 " }, "besitzer/repo");
  assert.equal(minimal.tag, "v1.0.0");
  assert.equal(minimal.url, "https://github.com/besitzer/repo/releases/tag/v1.0.0");
  assert.equal(minimal.installer, null);
});

test("loadConfig reads config.json, merges defaults and respects env override", async () => {
  await withTempDir(async dir => {
    await writeFile(
      path.join(dir, "config.json"),
      JSON.stringify({
        token: "file-token",
        githubRepo: "besitzer/repo",
        releaseCheckMinutes: 5,
        announceChannelId: "chan-1",
        welcome: { enabled: true, channelId: "chan-2" },
        timezone: "America/New_York"
      })
    );

    const { config } = await loadConfig({ cwd: dir, env: {} });
    assert.equal(config.token, "file-token");
    assert.equal(config.githubRepo, "besitzer/repo");
    assert.equal(config.releaseCheckMinutes, 5);
    assert.equal(config.announceChannelId, "chan-1");
    assert.deepEqual(config.welcome, { enabled: true, channelId: "chan-2" });
    assert.equal(config.timezone, "America/New_York");
    assert.equal(config.dataDir, path.join(dir, "data"));

    const { config: envConfig } = await loadConfig({ cwd: dir, env: { MALVO_TOKEN: "env-token" } });
    assert.equal(envConfig.token, "env-token");
  });
});

test("loadConfig validates token, repo and falls back on bad values", async () => {
  await withTempDir(async dir => {
    await assert.rejects(() => loadConfig({ cwd: dir, env: {} }), /fehlt/);

    await writeFile(path.join(dir, "config.json"), JSON.stringify({ token: "DEIN_BOT_TOKEN" }));
    await assert.rejects(() => loadConfig({ cwd: dir, env: {} }), /Kein Bot-Token/);

    await writeFile(path.join(dir, "config.json"), JSON.stringify({ token: "abc", githubRepo: "ungueltig" }));
    await assert.rejects(() => loadConfig({ cwd: dir, env: {} }), /githubRepo/);

    await writeFile(
      path.join(dir, "config.json"),
      JSON.stringify({
        token: "abc",
        githubRepo: "a/b",
        releaseCheckMinutes: -3,
        timezone: "Mars/Olympus",
        welcome: { enabled: true, channelId: "" }
      })
    );
    const { config } = await loadConfig({ cwd: dir, env: {} });
    assert.equal(config.releaseCheckMinutes, 10);
    assert.equal(config.timezone, "Europe/Berlin");
    assert.equal(config.welcome.enabled, false);
    assert.equal(config.announceOnFirstRun, false);
  });
});

test("JsonStore persists reminders and release baseline", async () => {
  await withTempDir(async dir => {
    const file = path.join(dir, "nested", "state.json");
    const store = new JsonStore(file, { logger: silentLogger });
    await store.load();
    assert.deepEqual(store.data, { lastReleaseTag: null, reminders: [] });

    store.data.lastReleaseTag = "v0.3.0";
    store.data.reminders.push({
      id: "r1",
      userId: "u1",
      channelId: "c1",
      guildId: "g1",
      username: "luk",
      text: "Test",
      dueAt: 123,
      createdAt: 100
    });
    await store.save();

    const reloaded = new JsonStore(file, { logger: silentLogger });
    await reloaded.load();
    assert.equal(reloaded.data.lastReleaseTag, "v0.3.0");
    assert.equal(reloaded.data.reminders.length, 1);
    assert.equal(reloaded.data.reminders[0].text, "Test");

    await writeFile(file, "kein json");
    const broken = new JsonStore(file, { logger: silentLogger });
    await broken.load();
    assert.deepEqual(broken.data, { lastReleaseTag: null, reminders: [] });
    assert.deepEqual(JSON.parse(await readFile(file, "utf8")), { lastReleaseTag: null, reminders: [] });
  });
});

test("MalvoApi sends auth header and parses JSON errors", async () => {
  const calls = [];
  const api = new MalvoApi({
    token: "secret",
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith("/fail")) {
        return new Response(JSON.stringify({ error: "Nope" }), { status: 403 });
      }
      if (url.endsWith("/empty")) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  });

  const result = await api.request("/ok");
  assert.deepEqual(result, { ok: true });
  assert.equal(calls[0].url, "https://malvo.eu/api/v1/ok");
  assert.equal(calls[0].init.headers.Authorization, "Bot secret");
  assert.match(calls[0].init.headers["User-Agent"], /MalvoCordBot/);

  assert.equal(await api.request("/empty"), null);

  await assert.rejects(
    () => api.request("/fail"),
    error => error instanceof MalvoApiError && error.status === 403 && error.message === "Nope"
  );
});

test("MalvoApi sanitizes idempotency keys and builds endpoints", async () => {
  const calls = [];
  const api = new MalvoApi({
    token: "secret",
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: "m1" }), { status: 201 });
    }
  });

  await api.sendMessage("chan 1", { content: "hi" }, { idempotencyKey: "release:v0.4.0+beta/1" });
  assert.equal(calls[0].url, "https://malvo.eu/api/v1/channels/chan%201/messages");
  assert.equal(calls[0].init.headers["Idempotency-Key"], sanitizeIdempotencyKey("release:v0.4.0+beta/1"));
  assert.equal(calls[0].init.headers["Idempotency-Key"], "release:v0.4.0-beta-1");

  await api.createPoll("chan-1", { question: "Q?", choices: ["A", "B"] });
  assert.equal(calls[1].url, "https://malvo.eu/api/v1/channels/chan-1/polls");
  assert.equal(calls[1].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[1].init.body), { question: "Q?", choices: ["A", "B"] });

  await api.deferInteraction("inter 1", true);
  assert.equal(calls[2].url, "https://malvo.eu/api/v1/interactions/inter%201/defer");
  assert.deepEqual(JSON.parse(calls[2].init.body), { ephemeral: true });

  await api.replyInteraction("i1", { content: "ok", ephemeral: true });
  assert.equal(calls[3].url, "https://malvo.eu/api/v1/interactions/i1/reply");

  await api.sendPrivateMessage("c1", "u1", { content: "psst" }, { idempotencyKey: "k1" });
  assert.equal(calls[4].url, "https://malvo.eu/api/v1/channels/c1/private-messages");
  assert.deepEqual(JSON.parse(calls[4].init.body), { user_id: "u1", content: "psst" });

  assert.equal(sanitizeIdempotencyKey(""), "malvocord");
  assert.equal(sanitizeIdempotencyKey("x".repeat(200)).length, 128);
});

test("release provider caches results and handles 404", async () => {
  let calls = 0;
  let now = 1000;
  const provider = createReleaseProvider({
    repo: "besitzer/repo",
    logger: silentLogger,
    now: () => now,
    fetchImpl: async () => {
      calls++;
      return new Response(
        JSON.stringify({ tag_name: "v1.2.3", html_url: "https://github.com/besitzer/repo/releases/tag/v1.2.3" }),
        { status: 200 }
      );
    }
  });

  const first = await provider.fetchLatest();
  assert.equal(first.tag, "v1.2.3");
  now += 10_000;
  const second = await provider.fetchLatest();
  assert.equal(second.tag, "v1.2.3");
  assert.equal(calls, 1);

  now += 10 * 60 * 1000;
  await provider.fetchLatest();
  assert.equal(calls, 2);

  const notFound = createReleaseProvider({
    repo: "besitzer/repo",
    logger: silentLogger,
    fetchImpl: async () => new Response("not found", { status: 404 })
  });
  assert.equal(await notFound.fetchLatest(), null);
});

test("release provider retries failures and uses stale cache", async () => {
  let calls = 0;
  const provider = createReleaseProvider({
    repo: "besitzer/repo",
    logger: silentLogger,
    cacheMs: 0,
    fetchImpl: async () => {
      calls++;
      if (calls <= 1) {
        return new Response(JSON.stringify({ tag_name: "v1.0.0" }), { status: 200 });
      }
      throw new Error("offline");
    }
  });

  const fresh = await provider.fetchLatest({ force: true });
  assert.equal(fresh.tag, "v1.0.0");
  const stale = await provider.fetchLatest({ force: true });
  assert.equal(stale.tag, "v1.0.0");
  assert.equal(calls, 3);

  const failing = createReleaseProvider({
    repo: "besitzer/repo",
    logger: silentLogger,
    fetchImpl: async () => new Response("boom", { status: 500 })
  });
  await assert.rejects(() => failing.fetchLatest(), /GitHub HTTP 500/);
});
