import { buildReleaseEmbed } from "./format.js";

/**
 * Polls the GitHub release feed and posts new MalvoCord versions to the
 * configured channel. The first run stores a baseline (unless
 * announceOnFirstRun is enabled) so old releases are not posted on setup.
 */
export function createReleaseWatcher({ api, releases, store, config, logger = console }) {
  let timer = null;
  let initialTimer = null;
  let checking = false;

  async function checkNow() {
    if (checking) return { skipped: true };
    checking = true;
    try {
      const release = await releases.fetchLatest();
      if (!release) return { release: null, announced: false };

      const previous = store.data.lastReleaseTag;
      if (!previous && !config.announceOnFirstRun) {
        store.data.lastReleaseTag = release.tag;
        await store.save();
        logger.log(`[release] ${release.tag} als Ausgangsstand gespeichert (keine Ankündigung).`);
        return { release, announced: false, baseline: true };
      }
      if (previous === release.tag) return { release, announced: false };

      if (!config.announceChannelId) {
        store.data.lastReleaseTag = release.tag;
        await store.save();
        logger.warn("[release] Kein announceChannelId konfiguriert – Release wird nicht angekündigt.");
        return { release, announced: false, missingChannel: true };
      }

      await api.sendMessage(
        config.announceChannelId,
        {
          content: `🚀 **Neues MalvoCord-Release: ${release.name}**`,
          embeds: [buildReleaseEmbed(release, { timeZone: config.timezone })]
        },
        { idempotencyKey: `release:${release.tag}` }
      );
      store.data.lastReleaseTag = release.tag;
      await store.save();
      logger.log(`[release] ${release.tag} im Kanal ${config.announceChannelId} angekündigt.`);
      return { release, announced: true };
    } finally {
      checking = false;
    }
  }

  function runSafely() {
    checkNow().catch(error => logger.error(`[release] Prüfung fehlgeschlagen: ${error.message}`));
  }

  function start({ initialDelayMs = 2000 } = {}) {
    if (timer) return;
    const intervalMs = config.releaseCheckMinutes * 60 * 1000;
    timer = setInterval(runSafely, intervalMs);
    timer.unref?.();
    initialTimer = setTimeout(runSafely, initialDelayMs);
    initialTimer.unref?.();
  }

  function stop() {
    if (timer) clearInterval(timer);
    if (initialTimer) clearTimeout(initialTimer);
    timer = null;
    initialTimer = null;
  }

  return { checkNow, start, stop };
}
