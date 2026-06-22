const SITE_URL = 'https://aidesignfeeds.com';
const FEED_URL = SITE_URL + '/rss.xml';
const FROM_NAME = 'AI Design Feeds';
const FROM_EMAIL = 'newsletter@aidesignfeeds.com';
const SUBSCRIBE_DOMAIN = 'https://aidesignfeeds-subscribe.yuanyuan-hu.workers.dev';
const MAX_ARTICLES = 10;

function parseRSS(xml) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = (block.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    const link = (block.match(/<link>([^<]*)<\/link>/) || [])[1] || '';
    const desc = (block.match(/<description>([^<]*)<\/description>/) || [])[1] || '';
    const pubDate = (block.match(/<pubDate>([^<]*)<\/pubDate>/) || [])[1] || '';
    const creator = (block.match(/<dc:creator>([^<]*)<\/dc:creator>/) || [])[1] || '';
    if (title && link) {
      items.push({ title, link, description: desc, pubDate, creator });
    }
  }
  return items;
}

function buildDigestHTML(items) {
  const articles = items.slice(0, MAX_ARTICLES)
    .map(a => {
      const desc = a.description
        ? a.description.replace(/<[^>]+>/g, '').slice(0, 200)
        : '';
      return `
    <tr>
      <td style="padding:20px 0;border-bottom:1px solid rgba(0,0,0,0.08)">
        <h3 style="margin:0 0 6px;font-size:15px;line-height:1.35;font-weight:500">
          <a href="${a.link}" style="color:#030213;text-decoration:none">${a.title}</a>
        </h3>
        ${desc ? '<p style="margin:0;color:#717182;font-size:13px;line-height:1.5">' + desc + '...</p>' : ''}
        <p style="margin:6px 0 0;color:#717182;font-size:11px">${a.creator ? a.creator + ' · ' : ''}${formatDate(a.pubDate)}</p>
      </td>
    </tr>`;
    }).join('');

  return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#ffffff;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Inter,'Helvetica Neue',Arial,sans-serif">
<table align="center" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;margin:0 auto">
  <tr><td style="padding:32px 24px 8px">
    <h1 style="font-size:22px;margin:0;color:#030213;font-weight:500">AI Design Feeds</h1>
    <p style="color:#717182;margin:4px 0 0;font-size:13px">Curating the best of AI + Design</p>
  </td></tr>
  <tr><td style="padding:16px 24px">
    <table cellpadding="0" cellspacing="0" style="width:100%;border-radius:10px;border:1px solid rgba(0,0,0,0.08);background:#ffffff">
      <tr><td style="padding:0 20px">
        ${articles}
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:0 24px 32px;text-align:center;color:#717182;font-size:11px;line-height:1.5">
    <a href="${SITE_URL}" style="color:#030213">${SITE_URL}</a><br/>
    <a href="${SUBSCRIBE_DOMAIN}/?unsubscribe={{EMAIL}}" style="color:#030213;font-size:11px">Unsubscribe</a>
  </td></tr>
</table></body></html>`;
}

function buildDigestText(items) {
  const articles = items.slice(0, MAX_ARTICLES)
    .map((a, i) => `${i + 1}. ${a.title}\n   ${a.link}`)
    .join('\n\n');
  return `AI Design Feeds — Curating the best of AI + Design\n\n${articles}\n\n${SITE_URL}\n\nTo unsubscribe: ${SUBSCRIBE_DOMAIN}/?unsubscribe={{EMAIL}}`;
}

function formatDate(pubDate) {
  try {
    const d = new Date(pubDate);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return ''; }
}

export default {
  async fetch() {
    return new Response("AI Design Feeds Scheduler OK", { status: 200 });
  },

  async scheduled(controller, env, ctx) {
    console.log("[Scheduler] Starting daily digest...");

    // 1. Trigger Pages deploy
    if (env.DEPLOY_HOOK_URL) {
      try {
        const res = await fetch(env.DEPLOY_HOOK_URL, { method: "POST" });
        console.log("[Scheduler] Deploy hook:", res.status, res.ok ? 'OK' : 'FAILED');
      } catch (err) {
        console.error("[Scheduler] Deploy hook error:", err);
      }
    }

    // 2. Refresh KV cache (if cache worker is deployed)
    if (env.CACHE_REFRESH_URL && env.CACHE_REFRESH_TOKEN) {
      try {
        const res = await fetch(`${env.CACHE_REFRESH_URL}?token=${env.CACHE_REFRESH_TOKEN}`, { method: "POST" });
        console.log("[Scheduler] Cache refresh:", res.status);
      } catch (err) {
        console.error("[Scheduler] Cache refresh error:", err);
      }
    }

    // Wait a moment for deploy to start, then fetch fresh RSS
    await new Promise(r => setTimeout(r, 5000));

    // 3. Fetch and parse site RSS feed
    let items = [];
    try {
      const res = await fetch(FEED_URL, {
        headers: { 'User-Agent': 'aidesignfeeds-scheduler/1.0' },
      });
      if (res.ok) {
        const xml = await res.text();
        items = parseRSS(xml);
        console.log(`[Scheduler] Fetched ${items.length} articles from RSS`);
      } else {
        console.error(`[Scheduler] RSS fetch failed: ${res.status}`);
      }
    } catch (err) {
      console.error("[Scheduler] RSS fetch error:", err);
    }

    if (items.length === 0) {
      console.log("[Scheduler] No articles, skipping digest");
      return;
    }

    // 4. List subscribers from KV
    let subscribers = [];
    try {
      const list = await env.KV.list({ prefix: "sub:" });
      subscribers = list.keys.map(k => k.name.replace("sub:", ""));
      console.log(`[Scheduler] Found ${subscribers.length} subscribers`);
    } catch (err) {
      console.error("[Scheduler] KV list error:", err);
      return;
    }

    if (subscribers.length === 0) {
      console.log("[Scheduler] No subscribers, skipping digest");
      return;
    }

    // 5. Send digest to each subscriber
    const digestHTML = buildDigestHTML(items);
    const digestText = buildDigestText(items);

    let sent = 0;
    let failed = 0;

    for (const email of subscribers) {
      try {
        await env.EMAIL.send({
          to: email,
          from: { email: FROM_EMAIL, name: FROM_NAME },
          subject: `AI Design Feeds — ${items[0].title}`,
          html: digestHTML.replace('{{EMAIL}}', encodeURIComponent(email)),
          text: digestText.replace('{{EMAIL}}', encodeURIComponent(email)),
        });
        sent++;
      } catch (err) {
        console.error(`[Scheduler] Failed to send to ${email}:`, err);
        failed++;
      }
    }

    console.log(`[Scheduler] Digest complete: ${sent} sent, ${failed} failed`);
  },
};
