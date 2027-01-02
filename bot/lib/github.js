const GITHUB_API = "https://api.github.com";

export function normalizeRelease(data, repo = "") {
  if (!data || typeof data !== "object" || typeof data.tag_name !== "string" || !data.tag_name.trim()) return null;
  const tag = data.tag_name.trim();
  const assets = Array.isArray(data.assets)
    ? data.assets.filter(asset => asset && typeof asset.name === "string" && typeof (asset.browser_download_url || asset.url) === "string")
    : [];
  const installer =
    assets.find(asset => /^MalvoCord-Setup-.*\.exe$/i.test(asset.name)) ||
    assets.find(asset => /\.exe$/i.test(asset.name)) ||
    null;
  const url =
    typeof data.html_url === "string" && data.html_url.startsWith("https://")
      ? data.html_url
      : repo
        ? `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`
        : "";
  return {
    tag,
    name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : `MalvoCord ${tag}`,
    url,
    body: typeof data.body === "string" ? data.body : "",
    publishedAt: typeof data.published_at === "string" ? data.published_at : null,
    installer: installer
      ? {
          name: installer.name,
          url: installer.browser_download_url || installer.url,
          size: Number(installer.size) || 0
        }
      : null,
    assets: assets.map(asset => ({
      name: asset.name,
      url: asset.browser_download_url || asset.url,
      size: Number(asset.size) || 0
    }))
  };
}

export function createReleaseProvider({
  repo,
  token = "",
  fetchImpl = globalThis.fetch,
  cacheMs = 5 * 60 * 1000,
  logger = console,
  now = () => Date.now()
} = {}) {
  if (!repo) throw new Error("createReleaseProvider benötigt ein Repository.");
  let cache = null;

  async function fetchLatest({ force = false } = {}) {
    if (!force && cache && now() - cache.at < cacheMs) return cache.release;

    const headers = {
      "User-Agent": "MalvoCordBot/1.0 (+https://github.com/lukasrickes540-oss/malvo-plagin)",
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetchImpl(`${GITHUB_API}/repos/${repo}/releases/latest`, {
          headers,
          signal: AbortSignal.timeout(15000)
        });
        if (response.status === 404) {
          cache = { at: now(), release: null };
          return null;
        }
        if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
        const release = normalizeRelease(await response.json(), repo);
        cache = { at: now(), release };
        return release;
      } catch (error) {
        lastError = error;
      }
    }
    if (cache) {
      logger.warn(`[github] Release-Abfrage fehlgeschlagen (${lastError?.message || "unbekannt"}), nutze letzten Stand.`);
      return cache.release;
    }
    throw lastError || new Error("Release-Abfrage fehlgeschlagen.");
  }

  return { fetchLatest };
}
