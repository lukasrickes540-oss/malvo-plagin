import { readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULTS = {
  githubRepo: "lukasrickes540-oss/malvo-plagin",
  releaseCheckMinutes: 10,
  announceChannelId: "",
  announceOnFirstRun: false,
  timezone: "Europe/Berlin",
  welcome: {
    enabled: false,
    channelId: ""
  }
};

function validTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat("de-DE", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads config.json from the working directory (or the file set in
 * MALVOCORD_BOT_CONFIG) and merges it with defaults. MALVO_TOKEN overrides
 * the token from the file, which is handy for local runs.
 */
export async function loadConfig({ cwd = process.cwd(), env = process.env } = {}) {
  const configPath = env.MALVOCORD_BOT_CONFIG
    ? path.resolve(cwd, env.MALVOCORD_BOT_CONFIG)
    : path.join(cwd, "config.json");

  let raw;
  try {
    raw = JSON.parse(await readFile(configPath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`Konfigurationsdatei fehlt: ${configPath}. Bitte config.json anlegen (Vorlage: config.example.json).`);
    }
    throw new Error(`Konfiguration konnte nicht gelesen werden (${configPath}): ${error.message}`);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`Konfiguration in ${configPath} muss ein JSON-Objekt sein.`);
  }

  const config = {
    ...DEFAULTS,
    ...raw,
    welcome: { ...DEFAULTS.welcome, ...(raw.welcome && typeof raw.welcome === "object" ? raw.welcome : {}) }
  };

  config.token = String(env.MALVO_TOKEN || raw.token || "").trim();
  if (!config.token || config.token === "DEIN_BOT_TOKEN") {
    throw new Error("Kein Bot-Token gefunden. Trage ihn in config.json als \"token\" ein oder setze MALVO_TOKEN.");
  }

  if (typeof config.githubRepo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(config.githubRepo)) {
    throw new Error("githubRepo muss im Format \"besitzer/repo\" angegeben werden.");
  }

  const minutes = Number(config.releaseCheckMinutes);
  config.releaseCheckMinutes = Number.isFinite(minutes) && minutes >= 1 ? Math.min(minutes, 1440) : DEFAULTS.releaseCheckMinutes;

  const tz = typeof raw.timezone === "string" && raw.timezone.trim() ? raw.timezone.trim() : DEFAULTS.timezone;
  config.timezone = validTimeZone(tz) ? tz : DEFAULTS.timezone;

  config.announceChannelId = typeof raw.announceChannelId === "string" ? raw.announceChannelId.trim() : "";
  config.announceOnFirstRun = raw.announceOnFirstRun === true;
  config.welcome.channelId = typeof config.welcome.channelId === "string" ? config.welcome.channelId.trim() : "";
  config.welcome.enabled = config.welcome.enabled === true && config.welcome.channelId.length > 0;

  const dataDir = typeof raw.dataDir === "string" && raw.dataDir.trim() ? raw.dataDir.trim() : "data";
  config.dataDir = path.resolve(cwd, dataDir);

  return { config, configPath };
}
