import { randomInt } from "node:crypto";
import {
  BRAND_COLOR,
  ERROR_COLOR,
  SUCCESS_COLOR,
  buildHelpEmbed,
  buildMalvoCordEmbed,
  buildReleaseEmbed,
  formatDate,
  formatUptime
} from "./format.js";
import {
  MAX_REMINDER_MS,
  MIN_REMINDER_MS,
  formatDuration,
  parseDuration
} from "./reminders.js";

export class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = "UserError";
  }
}

export const COMMAND_DEFINITIONS = [
  { name: "hilfe", description: "Zeigt alle Befehle des MalvoCord-Bots." },
  { name: "malvocord", description: "Zeigt Infos, Download-Link und die neueste Version von MalvoCord." },
  { name: "release", description: "Zeigt die neueste MalvoCord-Version von GitHub." },
  {
    name: "wuerfel",
    description: "Würfelt eine Zahl.",
    options: [
      { name: "seiten", description: "Anzahl der Seiten (Standard: 6, erlaubt: 2–1000)", type: "integer", required: false }
    ]
  },
  { name: "muenze", description: "Wirft eine Münze: Kopf oder Zahl." },
  {
    name: "umfrage",
    description: "Startet eine Umfrage mit bis zu 5 Antworten.",
    options: [
      { name: "frage", description: "Die Frage der Umfrage", type: "string", required: true },
      { name: "antwort1", description: "Erste Antwortmöglichkeit", type: "string", required: true },
      { name: "antwort2", description: "Zweite Antwortmöglichkeit", type: "string", required: true },
      { name: "antwort3", description: "Dritte Antwortmöglichkeit (optional)", type: "string", required: false },
      { name: "antwort4", description: "Vierte Antwortmöglichkeit (optional)", type: "string", required: false },
      { name: "antwort5", description: "Fünfte Antwortmöglichkeit (optional)", type: "string", required: false },
      {
        name: "dauer",
        description: "Wie lange die Umfrage läuft (Standard: 24 Stunden)",
        type: "string",
        required: false,
        choices: [
          { name: "1 Stunde", value: "1" },
          { name: "6 Stunden", value: "6" },
          { name: "24 Stunden", value: "24" },
          { name: "3 Tage", value: "72" },
          { name: "7 Tage", value: "168" }
        ]
      },
      { name: "mehrfach", description: "Mehrere Antworten pro Person erlauben", type: "boolean", required: false }
    ]
  },
  {
    name: "erinnere",
    description: "Lässt dich später per privater Nachricht erinnern.",
    options: [
      { name: "dauer", description: "Wann? z. B. 10m, 1h30m oder 1t", type: "string", required: true },
      { name: "text", description: "Woran soll ich dich erinnern?", type: "string", required: true }
    ]
  },
  { name: "ping", description: "Prüft, ob der Bot online ist." }
];

const POLL_DURATIONS = new Set([1, 6, 24, 72, 168]);

function clean(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function quote(text) {
  return text
    .split(/\r?\n/)
    .map(line => `> ${line}`)
    .join("\n");
}

function resolveUserId(interaction) {
  return interaction.user?.id || interaction.member?.user?.id || interaction.member?.id || null;
}

function resolveUsername(interaction) {
  return interaction.user?.username || interaction.member?.user?.username || "";
}

export function createCommandHandler({ api, releases, reminders, config, logger = console } = {}) {
  async function route(interaction, { respond, defer }) {
    const options = interaction.options && typeof interaction.options === "object" ? interaction.options : {};

    switch (interaction.command) {
      case "hilfe": {
        await respond({ embeds: [buildHelpEmbed()] }, { ephemeral: true });
        return;
      }

      case "ping": {
        await respond(
          {
            embeds: [
              {
                title: "Pong! 🏓",
                description: `Der Bot ist online.\nLaufzeit: **${formatUptime(process.uptime())}**`,
                color: SUCCESS_COLOR
              }
            ]
          },
          { ephemeral: true }
        );
        return;
      }

      case "malvocord": {
        await defer(true);
        let release = null;
        try {
          release = await releases.fetchLatest();
        } catch (error) {
          logger.warn(`[command] /malvocord: GitHub-Release konnte nicht geladen werden: ${error.message}`);
        }
        await respond({ embeds: [buildMalvoCordEmbed(release, { timeZone: config.timezone })] });
        return;
      }

      case "release": {
        await defer(true);
        let release;
        try {
          release = await releases.fetchLatest();
        } catch (error) {
          logger.warn(`[command] /release: GitHub-Release konnte nicht geladen werden: ${error.message}`);
          throw new UserError("Die neueste Version konnte gerade nicht von GitHub geladen werden. Versuche es später erneut.");
        }
        if (!release) {
          await respond({ content: "Es wurde kein Release gefunden." });
          return;
        }
        await respond({ embeds: [buildReleaseEmbed(release, { timeZone: config.timezone })] });
        return;
      }

      case "wuerfel": {
        let pages = 6;
        if (options.seiten !== undefined && options.seiten !== null && options.seiten !== "") {
          pages = Number(options.seiten);
          if (!Number.isInteger(pages) || pages < 2 || pages > 1000) {
            throw new UserError("Bitte wähle eine ganze Zahl zwischen 2 und 1000 Seiten.");
          }
        }
        const result = randomInt(1, pages + 1);
        await respond(
          {
            embeds: [
              {
                title: "🎲 Würfelwurf",
                description: `Du hast **${result}** gewürfelt (W${pages}).`,
                color: BRAND_COLOR
              }
            ]
          },
          { ephemeral: true }
        );
        return;
      }

      case "muenze": {
        const result = randomInt(0, 2) === 0 ? "Kopf" : "Zahl";
        await respond(
          {
            embeds: [
              {
                title: "🪙 Münzwurf",
                description: `Es ist **${result}**!`,
                color: BRAND_COLOR
              }
            ]
          },
          { ephemeral: true }
        );
        return;
      }

      case "umfrage": {
        const question = clean(options.frage);
        if (!question) throw new UserError("Bitte gib eine Frage an.");
        if (question.length > 300) throw new UserError("Die Frage darf höchstens 300 Zeichen lang sein.");

        const choices = [];
        for (let index = 1; index <= 5; index++) {
          const choice = clean(options[`antwort${index}`]);
          if (choice) choices.push(choice);
        }
        if (choices.length < 2) throw new UserError("Bitte gib mindestens zwei Antwortmöglichkeiten an.");
        if (choices.some(choice => choice.length > 100)) {
          throw new UserError("Jede Antwort darf höchstens 100 Zeichen lang sein.");
        }
        const unique = new Set(choices.map(choice => choice.toLocaleLowerCase("de-DE")));
        if (unique.size !== choices.length) throw new UserError("Die Antworten müssen unterschiedlich sein.");

        let durationHours = 24;
        if (options.dauer !== undefined && options.dauer !== null && options.dauer !== "") {
          durationHours = Number(options.dauer);
          if (!POLL_DURATIONS.has(durationHours)) throw new UserError("Bitte wähle eine gültige Dauer.");
        }
        const multiple = options.mehrfach === true;

        await defer(true);
        try {
          await api.createPoll(interaction.channel_id, {
            question,
            choices,
            duration_hours: durationHours,
            multiple
          });
        } catch (error) {
          if (error.status === 403) {
            throw new UserError("Mir fehlt die Berechtigung, in diesem Kanal Umfragen zu erstellen.");
          }
          throw new UserError(`Die Umfrage konnte nicht erstellt werden: ${error.message}`);
        }

        await respond(
          {
            embeds: [
              {
                title: "✅ Umfrage erstellt",
                description: `**${question}**\n\nStimme direkt in der Umfrage-Nachricht ab.`,
                color: SUCCESS_COLOR,
                fields: [
                  {
                    name: "Antworten",
                    value: choices.map((choice, index) => `${index + 1}. ${choice}`).join("\n"),
                    inline: false
                  },
                  {
                    name: "Dauer",
                    value: `${durationHours} ${durationHours === 1 ? "Stunde" : "Stunden"}${multiple ? " · Mehrfachauswahl" : ""}`,
                    inline: false
                  }
                ]
              }
            ]
          },
          { ephemeral: true }
        );
        return;
      }

      case "erinnere": {
        const rawDuration = clean(options.dauer);
        const durationMs = parseDuration(rawDuration);
        if (!durationMs) {
          throw new UserError("Bitte gib eine Dauer wie `10m`, `1h30m` oder `1t` an.");
        }
        if (durationMs < MIN_REMINDER_MS) {
          throw new UserError("Die Erinnerung muss mindestens 10 Sekunden in der Zukunft liegen.");
        }
        if (durationMs > MAX_REMINDER_MS) {
          throw new UserError("Erinnerungen sind höchstens 30 Tage im Voraus möglich.");
        }
        const text = cleanText(options.text);
        if (!text) throw new UserError("Bitte gib an, woran ich dich erinnern soll.");
        if (text.length > 500) throw new UserError("Der Erinnerungstext darf höchstens 500 Zeichen lang sein.");

        const userId = resolveUserId(interaction);
        if (!userId || !interaction.channel_id) {
          throw new UserError("Ich konnte dein Mitgliedskonto oder den Kanal nicht erkennen.");
        }
        const reminder = await reminders.add({
          userId,
          channelId: interaction.channel_id,
          guildId: interaction.guild_id || null,
          username: resolveUsername(interaction),
          text,
          durationMs
        });
        await respond(
          {
            embeds: [
              {
                title: "⏰ Erinnerung gesetzt",
                description: `Ich erinnere dich am **${formatDate(reminder.dueAt, config.timezone)}** an:\n${quote(text)}`,
                color: BRAND_COLOR,
                fields: [
                  { name: "Dauer", value: formatDuration(durationMs), inline: true },
                  { name: "Zustellung", value: "Private Nachricht", inline: true }
                ],
                footer: { text: "Falls die private Nachricht nicht ankommt, schreibe ich im Kanal." }
              }
            ]
          },
          { ephemeral: true }
        );
        return;
      }

      default:
        throw new UserError("Diesen Befehl kenne ich nicht.");
    }
  }

  return async function handleInteraction(interaction) {
    if (!interaction || interaction.type !== "command") return;
    const state = { responded: false, deferred: false };

    const respond = async (payload, { ephemeral = true } = {}) => {
      if (state.responded) {
        logger.warn(`[command] /${interaction.command}: zweite Antwort ignoriert.`);
        return;
      }
      state.responded = true;
      const body = { ...payload };
      if (!state.deferred) body.ephemeral = ephemeral;
      await api.replyInteraction(interaction.id, body);
    };

    const defer = async (ephemeral = true) => {
      await api.deferInteraction(interaction.id, ephemeral);
      state.deferred = true;
    };

    try {
      await route(interaction, { respond, defer });
    } catch (error) {
      logger.error(`[command] /${interaction.command} fehlgeschlagen:`, error?.stack || error);
      if (!state.responded) {
        const description =
          error instanceof UserError
            ? error.message
            : "Der Befehl konnte nicht ausgeführt werden. Bitte versuche es später erneut.";
        try {
          await respond({ embeds: [{ title: "Fehler", description, color: ERROR_COLOR }] }, { ephemeral: true });
        } catch (replyError) {
          logger.error(`[command] Fehlerantwort auf /${interaction.command} fehlgeschlagen: ${replyError.message}`);
        }
      }
    }
  };
}
