import path from "node:path";
import { pathToFileURL } from "node:url";
import { io } from "socket.io-client";
import { loadConfig } from "./lib/config.js";
import { MalvoApi } from "./lib/api.js";
import { JsonStore } from "./lib/store.js";
import { createReleaseProvider } from "./lib/github.js";
import { ReminderService } from "./lib/reminders.js";
import { createReleaseWatcher } from "./lib/release-watcher.js";
import { COMMAND_DEFINITIONS, createCommandHandler } from "./lib/commands.js";

const GATEWAY_URL = "https://malvo.eu/bot";

export async function startBot({
  cwd = process.cwd(),
  env = process.env,
  ioImpl = io,
  fetchImpl = globalThis.fetch,
  logger = console,
  registerCommands = true,
  connectGateway = true,
  startBackgroundTasks = true,
  initialReleaseDelayMs = 2000
} = {}) {
  const { config, configPath } = await loadConfig({ cwd, env });
  logger.log(`[bot] Konfiguration geladen: ${configPath}`);

  const api = new MalvoApi({ token: config.token, fetchImpl });
  const store = new JsonStore(path.join(config.dataDir, "state.json"), { logger });
  await store.load();

  const releases = createReleaseProvider({
    repo: config.githubRepo,
    token: config.githubToken || "",
    fetchImpl,
    logger
  });
  const reminders = new ReminderService({ store, api, timezone: config.timezone, logger });
  const handleInteraction = createCommandHandler({ api, releases, reminders, config, logger });
  const releaseWatcher = createReleaseWatcher({ api, releases, store, config, logger });

  let stopped = false;
  let commandRetryTimer = null;

  const register = async () => {
    try {
      await api.registerGlobalCommands(COMMAND_DEFINITIONS);
      logger.log(`[bot] ${COMMAND_DEFINITIONS.length} Slash-Befehle registriert.`);
      return true;
    } catch (error) {
      logger.error(`[bot] Befehle konnten nicht registriert werden: ${error.message}`);
      if (!stopped) {
        if (commandRetryTimer) clearTimeout(commandRetryTimer);
        commandRetryTimer = setTimeout(() => {
          commandRetryTimer = null;
          if (!stopped) register();
        }, 30000);
        commandRetryTimer.unref?.();
      }
      return false;
    }
  };

  if (registerCommands) await register();

  let gateway = null;
  const seenInteractions = new Map();
  const rememberInteraction = id => {
    const now = Date.now();
    for (const [key, at] of seenInteractions) {
      if (now - at > 10 * 60 * 1000) seenInteractions.delete(key);
    }
    if (seenInteractions.has(id)) return false;
    seenInteractions.set(id, now);
    return true;
  };

  if (connectGateway) {
    gateway = ioImpl(GATEWAY_URL, {
      auth: { token: config.token },
      transports: ["websocket", "polling"],
      tryAllTransports: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000
    });

    gateway.on("connect", () => logger.log("[bot] Gateway verbunden."));
    gateway.on("ready", data => {
      const guildCount = Array.isArray(data?.guilds) ? data.guilds.length : 0;
      logger.log(`[bot] Online als ${data?.user?.username || "Bot"} auf ${guildCount} Server(n).`);
    });
    gateway.on("disconnect", reason => logger.warn(`[bot] Gateway getrennt: ${reason}`));
    gateway.on("connect_error", error => {
      const detail = error?.description?.message || error?.description || error?.message || "unbekannt";
      logger.error(`[bot] Gateway-Verbindung fehlgeschlagen: ${detail}`);
    });
    gateway.on("reconnect", info => {
      logger.log(`[bot] MALVO kündigt einen Neustart an (${info?.reason || "unbekannt"}). Verbinde automatisch neu.`);
    });
    gateway.on("interaction_create", interaction => {
      if (!interaction || interaction.type !== "command") return;
      if (interaction.id && !rememberInteraction(interaction.id)) {
        logger.warn(`[bot] Doppelte Interaktion ${interaction.id} ignoriert.`);
        return;
      }
      handleInteraction(interaction).catch(error => logger.error("[bot] Interaktion fehlgeschlagen:", error));
    });
    gateway.on("member_join", async data => {
      if (!config.welcome.enabled) return;
      const username = data?.user?.username;
      if (!username) return;
      try {
        await api.sendMessage(
          config.welcome.channelId,
          { content: `Willkommen @${username}! 👋 Schön, dass du auf dem Server bist.` },
          { idempotencyKey: `welcome:${data.guild_id || "guild"}:${data.user?.id || username}:${Date.now()}` }
        );
      } catch (error) {
        logger.warn(`[bot] Willkommensnachricht fehlgeschlagen: ${error.message}`);
      }
    });
  }

  if (startBackgroundTasks) {
    reminders.start();
    releaseWatcher.start({ initialDelayMs: initialReleaseDelayMs });
  }

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (commandRetryTimer) clearTimeout(commandRetryTimer);
    commandRetryTimer = null;
    reminders.stop();
    releaseWatcher.stop();
    try {
      gateway?.close();
    } catch {
      // ignore shutdown errors
    }
    logger.log("[bot] Gestoppt.");
  };

  return {
    config,
    configPath,
    api,
    store,
    releases,
    reminders,
    releaseWatcher,
    gateway,
    handleInteraction,
    register,
    stop
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const stamp = () => new Date().toISOString();
  const logger = {
    log: (...args) => console.log(stamp(), ...args),
    warn: (...args) => console.warn(stamp(), ...args),
    error: (...args) => console.error(stamp(), ...args)
  };
  process.on("unhandledRejection", reason => logger.error("[bot] Unbehandelte Promise-Ablehnung:", reason));
  process.on("uncaughtException", error => logger.error("[bot] Unbehandelter Fehler:", error));

  startBot({ logger })
    .then(bot => {
      const shutdown = signal => {
        logger.log(`[bot] ${signal} empfangen, beende…`);
        bot.stop().finally(() => process.exit(0));
      };
      process.once("SIGINT", () => shutdown("SIGINT"));
      process.once("SIGTERM", () => shutdown("SIGTERM"));
    })
    .catch(error => {
      logger.error(`[bot] Start fehlgeschlagen: ${error.message}`);
      process.exit(1);
    });
}
