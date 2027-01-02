import assert from "node:assert/strict";
import test from "node:test";

import { COMMAND_DEFINITIONS, createCommandHandler } from "../lib/commands.js";

const silentLogger = { log() {}, warn() {}, error() {} };

function createHarness({ release = null, releaseError = null, replyError = null } = {}) {
  const calls = { replies: [], defers: [], polls: [], reminders: [] };
  const api = {
    async replyInteraction(id, body) {
      if (replyError) throw new Error(replyError);
      calls.replies.push({ id, body });
      return { ok: true };
    },
    async deferInteraction(id, ephemeral) {
      calls.defers.push({ id, ephemeral });
      return { ok: true };
    },
    async createPoll(channelId, body) {
      calls.polls.push({ channelId, body });
      return { message_id: "poll-1" };
    }
  };
  const releases = {
    async fetchLatest() {
      if (releaseError) throw new Error(releaseError);
      return release;
    }
  };
  const reminders = {
    async add(data) {
      calls.reminders.push(data);
      return { ...data, id: "reminder-1", dueAt: data.durationMs + 1_800_000_000_000 };
    }
  };
  const config = { timezone: "Europe/Berlin" };
  const handle = createCommandHandler({ api, releases, reminders, config, logger: silentLogger });
  return { handle, calls };
}

function interaction(command, options = {}, extra = {}) {
  return {
    type: "command",
    id: "interaction-1",
    command,
    options,
    guild_id: "guild-1",
    channel_id: "channel-1",
    user: { id: "user-1", username: "luk" },
    ...extra
  };
}

const sampleRelease = {
  tag: "v0.3.0",
  name: "MalvoCord v0.3.0",
  url: "https://github.com/lukasrickes540-oss/malvo-plagin/releases/tag/v0.3.0",
  body: "**Full Changelog**: https://github.com/lukasrickes540-oss/malvo-plagin/compare/v0.2.3...v0.3.0",
  publishedAt: "2027-01-02T07:11:46Z",
  installer: {
    name: "MalvoCord-Setup-0.3.0.exe",
    url: "https://github.com/lukasrickes540-oss/malvo-plagin/releases/download/v0.3.0/MalvoCord-Setup-0.3.0.exe",
    size: 121844077
  }
};

test("COMMAND_DEFINITIONS are well-formed", () => {
  const names = new Set();
  for (const command of COMMAND_DEFINITIONS) {
    assert.match(command.name, /^[a-z0-9_-]{1,32}$/);
    assert.ok(!names.has(command.name), `duplicate command ${command.name}`);
    names.add(command.name);
    assert.ok(command.description.length > 0 && command.description.length <= 100);
    const optionNames = new Set();
    for (const option of command.options ?? []) {
      assert.match(option.name, /^[a-z0-9_-]{1,32}$/);
      assert.ok(!optionNames.has(option.name), `duplicate option ${option.name}`);
      optionNames.add(option.name);
      assert.ok(["string", "integer", "number", "boolean", "user", "channel", "role"].includes(option.type));
      assert.ok(option.description.length > 0 && option.description.length <= 100);
      if (option.choices) {
        for (const choice of option.choices) {
          assert.ok(choice.name.length > 0 && choice.name.length <= 100);
          assert.ok(choice.value.length > 0 && choice.value.length <= 100);
        }
      }
    }
  }
  const poll = COMMAND_DEFINITIONS.find(command => command.name === "umfrage");
  const required = poll.options.filter(option => option.required).map(option => option.name);
  assert.deepEqual(required, ["frage", "antwort1", "antwort2"]);
});

test("ignores events that are not slash commands", async () => {
  const { handle, calls } = createHarness();
  await handle(null);
  await handle({ type: "component", custom_id: "x" });
  assert.equal(calls.replies.length, 0);
  assert.equal(calls.defers.length, 0);
});

test("/hilfe replies ephemerally with the help embed", async () => {
  const { handle, calls } = createHarness();
  await handle(interaction("hilfe"));
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.ephemeral, true);
  assert.equal(calls.replies[0].body.embeds[0].title, "MalvoCord Bot");
});

test("/ping replies with uptime", async () => {
  const { handle, calls } = createHarness();
  await handle(interaction("ping"));
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.ephemeral, true);
  assert.match(calls.replies[0].body.embeds[0].description, /online/);
  assert.match(calls.replies[0].body.embeds[0].description, /Laufzeit/);
});

test("/malvocord defers and shows the latest release", async () => {
  const { handle, calls } = createHarness({ release: sampleRelease });
  await handle(interaction("malvocord"));
  assert.deepEqual(calls.defers, [{ id: "interaction-1", ephemeral: true }]);
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.ephemeral, undefined);
  const embed = calls.replies[0].body.embeds[0];
  assert.equal(embed.title, "MalvoCord");
  assert.ok(embed.fields.some(field => field.value.includes("v0.3.0")));
  assert.ok(embed.fields.some(field => field.value.includes("MalvoCord-Setup-0.3.0.exe")));
});

test("/malvocord still replies when GitHub fails", async () => {
  const { handle, calls } = createHarness({ releaseError: "offline" });
  await handle(interaction("malvocord"));
  assert.equal(calls.defers.length, 1);
  assert.equal(calls.replies.length, 1);
  assert.ok(calls.replies[0].body.embeds[0].fields.some(field => field.value.includes("/releases")));
});

test("/release shows the latest GitHub release embed", async () => {
  const { handle, calls } = createHarness({ release: sampleRelease });
  await handle(interaction("release"));
  assert.deepEqual(calls.defers, [{ id: "interaction-1", ephemeral: true }]);
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.embeds[0].title, "MalvoCord v0.3.0");
});

test("/release reports an error embed when GitHub fails", async () => {
  const { handle, calls } = createHarness({ releaseError: "offline" });
  await handle(interaction("release"));
  assert.equal(calls.defers.length, 1);
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.embeds[0].title, "Fehler");
  assert.match(calls.replies[0].body.embeds[0].description, /GitHub/);
});

test("/wuerfel rolls within bounds and validates the sides", async () => {
  const { handle, calls } = createHarness();
  await handle(interaction("wuerfel"));
  assert.equal(calls.replies[0].body.ephemeral, true);
  let match = calls.replies[0].body.embeds[0].description.match(/Du hast \*\*(\d+)\*\* gewürfelt \(W6\)\./);
  assert.ok(match);
  let value = Number(match[1]);
  assert.ok(value >= 1 && value <= 6);

  await handle(interaction("wuerfel", { seiten: 20 }));
  match = calls.replies[1].body.embeds[0].description.match(/Du hast \*\*(\d+)\*\* gewürfelt \(W20\)\./);
  assert.ok(match);
  value = Number(match[1]);
  assert.ok(value >= 1 && value <= 20);

  await handle(interaction("wuerfel", { seiten: 1 }));
  assert.equal(calls.replies[2].body.embeds[0].title, "Fehler");
  assert.match(calls.replies[2].body.embeds[0].description, /zwischen 2 und 1000/);

  await handle(interaction("wuerfel", { seiten: 1001 }));
  assert.equal(calls.replies[3].body.embeds[0].title, "Fehler");

  await handle(interaction("wuerfel", { seiten: "viele" }));
  assert.equal(calls.replies[4].body.embeds[0].title, "Fehler");
});

test("/muenze returns Kopf or Zahl", async () => {
  const { handle, calls } = createHarness();
  await handle(interaction("muenze"));
  assert.equal(calls.replies[0].body.ephemeral, true);
  assert.match(calls.replies[0].body.embeds[0].description, /Es ist \*\*(Kopf|Zahl)\*\*!/);
});

test("/umfrage creates a native poll and confirms ephemerally", async () => {
  const { handle, calls } = createHarness();
  await handle(
    interaction("umfrage", {
      frage: "  Was   sollen wir spielen? ",
      antwort1: " Survival ",
      antwort2: "Skyblock",
      antwort3: "",
      antwort4: "Bedwars",
      antwort5: undefined,
      dauer: "6",
      mehrfach: true
    })
  );
  assert.deepEqual(calls.defers, [{ id: "interaction-1", ephemeral: true }]);
  assert.equal(calls.polls.length, 1);
  assert.deepEqual(calls.polls[0], {
    channelId: "channel-1",
    body: {
      question: "Was sollen wir spielen?",
      choices: ["Survival", "Skyblock", "Bedwars"],
      duration_hours: 6,
      multiple: true
    }
  });
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.ephemeral, undefined);
  const embed = calls.replies[0].body.embeds[0];
  assert.equal(embed.title, "✅ Umfrage erstellt");
  assert.ok(embed.fields.some(field => field.value.includes("Survival")));
});

test("/umfrage defaults to 24 hours and single choice", async () => {
  const { handle, calls } = createHarness();
  await handle(interaction("umfrage", { frage: "Pizza oder Pasta?", antwort1: "Pizza", antwort2: "Pasta" }));
  assert.equal(calls.polls[0].body.duration_hours, 24);
  assert.equal(calls.polls[0].body.multiple, false);
});

test("/umfrage validates its input before creating a poll", async () => {
  const cases = [
    [{ frage: "", antwort1: "A", antwort2: "B" }, /Frage/],
    [{ frage: "Frage", antwort1: "A", antwort2: " " }, /mindestens zwei/],
    [{ frage: "Frage", antwort1: "A", antwort2: "a" }, /unterschiedlich/],
    [{ frage: "Frage", antwort1: "A", antwort2: "B", antwort3: "A" }, /unterschiedlich/],
    [{ frage: "Frage", antwort1: "A", antwort2: "B", dauer: "5" }, /Dauer/],
    [{ frage: "x".repeat(301), antwort1: "A", antwort2: "B" }, /300 Zeichen/],
    [{ frage: "Frage", antwort1: "x".repeat(101), antwort2: "B" }, /100 Zeichen/]
  ];

  for (const [options, pattern] of cases) {
    const { handle, calls } = createHarness();
    await handle(interaction("umfrage", options));
    assert.equal(calls.defers.length, 0);
    assert.equal(calls.polls.length, 0);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].body.ephemeral, true);
    assert.equal(calls.replies[0].body.embeds[0].title, "Fehler");
    assert.match(calls.replies[0].body.embeds[0].description, pattern);
  }
});

test("/umfrage reports permission errors from the poll API", async () => {
  const calls = { replies: [], defers: [] };
  const api = {
    async replyInteraction(id, body) { calls.replies.push(body); },
    async deferInteraction(id, ephemeral) { calls.defers.push(ephemeral); },
    async createPoll() {
      const error = new Error("Missing permission create_polls");
      error.status = 403;
      throw error;
    }
  };
  const handle = createCommandHandler({
    api,
    releases: { async fetchLatest() { return null; } },
    reminders: { async add() { throw new Error("unused"); } },
    config: { timezone: "Europe/Berlin" },
    logger: silentLogger
  });
  await handle(interaction("umfrage", { frage: "Frage", antwort1: "A", antwort2: "B" }));
  assert.equal(calls.defers.length, 1);
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].embeds[0].title, "Fehler");
  assert.match(calls.replies[0].embeds[0].description, /Berechtigung/);
});

test("/erinnere stores a reminder and confirms with a date", async () => {
  const { handle, calls } = createHarness();
  await handle(interaction("erinnere", { dauer: "1h30m", text: "Rechnung bezahlen" }));
  assert.equal(calls.reminders.length, 1);
  assert.equal(calls.reminders[0].userId, "user-1");
  assert.equal(calls.reminders[0].channelId, "channel-1");
  assert.equal(calls.reminders[0].guildId, "guild-1");
  assert.equal(calls.reminders[0].username, "luk");
  assert.equal(calls.reminders[0].text, "Rechnung bezahlen");
  assert.equal(calls.reminders[0].durationMs, 90 * 60 * 1000);
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.ephemeral, true);
  assert.equal(calls.replies[0].body.embeds[0].title, "⏰ Erinnerung gesetzt");
  assert.match(calls.replies[0].body.embeds[0].description, /Rechnung bezahlen/);
});

test("/erinnere validates duration and text", async () => {
  const cases = [
    [{ dauer: "10x", text: "Test" }, /Dauer wie/],
    [{ dauer: "5s", text: "Test" }, /mindestens 10 Sekunden/],
    [{ dauer: "31d", text: "Test" }, /höchstens 30 Tage/],
    [{ dauer: "10m", text: "   " }, /woran ich dich erinnern soll/],
    [{ dauer: "10m", text: "x".repeat(501) }, /höchstens 500 Zeichen/]
  ];
  for (const [options, pattern] of cases) {
    const { handle, calls } = createHarness();
    await handle(interaction("erinnere", options));
    assert.equal(calls.reminders.length, 0);
    assert.equal(calls.replies.length, 1);
    assert.equal(calls.replies[0].body.embeds[0].title, "Fehler");
    assert.match(calls.replies[0].body.embeds[0].description, pattern);
  }
});

test("unknown commands produce an error embed", async () => {
  const { handle, calls } = createHarness();
  await handle(interaction("gibtsnicht"));
  assert.equal(calls.replies.length, 1);
  assert.equal(calls.replies[0].body.embeds[0].title, "Fehler");
});

test("failing replies do not throw out of the handler", async () => {
  const { handle } = createHarness({ replyError: "network down" });
  await assert.doesNotReject(() => handle(interaction("hilfe")));
});
