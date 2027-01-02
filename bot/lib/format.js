export const REPO_URL = "https://github.com/lukasrickes540-oss/malvo-plagin";
export const RELEASES_URL = `${REPO_URL}/releases`;
export const BRAND_COLOR = "#8b5cf6";
export const SUCCESS_COLOR = "#22c55e";
export const ERROR_COLOR = "#ef4444";

export function truncate(text, max) {
  const value = String(text ?? "");
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function formatDate(value, timeZone = "Europe/Berlin") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Unbekannt";
  try {
    return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(date);
  }
}

export function formatUptime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts = [];
  if (days) parts.push(`${days} ${days === 1 ? "Tag" : "Tage"}`);
  if (hours) parts.push(`${hours} Std.`);
  if (minutes) parts.push(`${minutes} Min.`);
  return parts.join(" ") || "< 1 Min.";
}

export function buildHelpEmbed() {
  return {
    title: "MalvoCord Bot",
    description: "Dein Helfer für den MalvoCord-Server. Hier findest du alle Befehle:",
    color: BRAND_COLOR,
    fields: [
      {
        name: "📦 MalvoCord",
        value: "`/malvocord` – Infos, Download und aktuelle Version\n`/release` – neueste Version von GitHub",
        inline: false
      },
      {
        name: "🛠️ Tools",
        value: "`/umfrage` – Abstimmung mit bis zu 5 Antworten starten\n`/erinnere` – Erinnerung per privater Nachricht\n`/ping` – prüfen, ob der Bot online ist",
        inline: false
      },
      {
        name: "🎲 Spaß",
        value: "`/wuerfel` – eine Zahl würfeln\n`/muenze` – Kopf oder Zahl",
        inline: false
      },
      {
        name: "🔗 Links",
        value: `[GitHub-Repository](${REPO_URL}) · [Releases](${RELEASES_URL})`,
        inline: false
      }
    ],
    footer: { text: "MalvoCord Bot · /hilfe" }
  };
}

export function buildReleaseEmbed(release, { timeZone = "Europe/Berlin" } = {}) {
  const description = release.body
    ? `${truncate(release.body.trim(), 1200)}\n\n[Release auf GitHub ansehen](${release.url})`
    : `Eine neue Version von **MalvoCord** ist verfügbar.\n\n[Release auf GitHub ansehen](${release.url})`;
  const fields = [
    { name: "Version", value: release.tag, inline: true },
    { name: "Veröffentlicht", value: formatDate(release.publishedAt, timeZone), inline: true }
  ];
  if (release.installer?.url) {
    fields.push({
      name: "Installer",
      value: `[${truncate(release.installer.name, 90)}](${release.installer.url})`,
      inline: false
    });
  } else {
    fields.push({ name: "Download", value: `[Release-Seite öffnen](${release.url})`, inline: false });
  }
  const embed = {
    title: release.name || `MalvoCord ${release.tag}`,
    url: release.url,
    description,
    color: BRAND_COLOR,
    fields,
    footer: { text: "MalvoCord Bot" }
  };
  const timestamp = new Date(release.publishedAt);
  if (!Number.isNaN(timestamp.getTime())) embed.timestamp = timestamp.toISOString();
  return embed;
}

export function buildMalvoCordEmbed(release, { timeZone = "Europe/Berlin" } = {}) {
  const fields = [];
  if (release) {
    fields.push({
      name: "Aktuelle Version",
      value: `[${release.tag}](${release.url}) · ${formatDate(release.publishedAt, timeZone)}`,
      inline: false
    });
    fields.push({
      name: "Download",
      value: release.installer?.url
        ? `[${release.installer.name}](${release.installer.url})`
        : `[Releases auf GitHub](${RELEASES_URL})`,
      inline: false
    });
  } else {
    fields.push({
      name: "Aktuelle Version",
      value: `Gerade nicht abrufbar – schau direkt in den [Releases](${RELEASES_URL}) nach.`,
      inline: false
    });
    fields.push({ name: "Download", value: `[Releases auf GitHub](${RELEASES_URL})`, inline: false });
  }
  fields.push({ name: "Quellcode", value: `[GitHub-Repository](${REPO_URL})`, inline: false });
  fields.push({
    name: "Mehr vom Bot",
    value: "`/hilfe` zeigt alle Befehle, `/release` die neueste Version.",
    inline: false
  });
  return {
    title: "MalvoCord",
    url: REPO_URL,
    description:
      "**MalvoCord** ist eine Desktop-App für MALVO mit modernem Plugin-Panel, Radio, Übersetzer, Sichtschutz, Streamer-Modus und automatischen Updates.",
    color: BRAND_COLOR,
    fields,
    footer: { text: "MalvoCord Bot" }
  };
}
