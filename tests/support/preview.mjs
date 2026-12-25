// What an app shows for a link: it asks for the page like the app does and
// reads the same few tags (og:title …). It never runs the page's code.

const APPS = {
  iMessage:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
  WhatsApp: "WhatsApp/2.23.20.0",
  Telegram: "TelegramBot (like TwitterBot)",
  Slack: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  Discord: "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
};
export const apps = Object.keys(APPS);

const ENTITIES = { "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&lt;": "<", "&gt;": ">" };
const plain = (text) => text?.replace(/&(amp|quot|#x27|lt|gt);/g, (e) => ENTITIES[e]);

export async function previewOf(url, app = "WhatsApp") {
  const r = await fetch(url, { headers: { "user-agent": APPS[app], accept: "*/*" } });
  const html = await r.text();
  const head = html.slice(0, html.indexOf("</head>"));
  const tag = (name) => plain(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(head)?.[1]);
  return {
    status: r.status,
    html,
    tab: plain(/<title>([^<]*)<\/title>/.exec(head)?.[1]),
    title: tag("og:title"),
    text: tag("og:description"),
    picture: tag("og:image"),
    size: `${tag("og:image:width")}x${tag("og:image:height")}`,
    site: tag("og:site_name"),
    card: tag("twitter:card"),
    twitter: [tag("twitter:title"), tag("twitter:image")],
  };
}
