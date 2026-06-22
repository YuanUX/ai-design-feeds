const SITE_URL = 'https://aidesignfeeds.com';
const ARTICLES_URL = SITE_URL + '/articles.json';
const FROM_NAME = 'AI Design Feeds';
const FROM_EMAIL = 'newsletter@aidesignfeeds.com';
const SUBSCRIBE_DOMAIN = 'https://aidesignfeeds-subscribe.yuanyuan-hu.workers.dev';
const WORKER_URL = 'https://aidesignfeeds-scheduler.yuanyuan-hu.workers.dev';
const MAX_ARTICLES = 10;

function buildDigestHTML(items, baseUrl) {
  const articles = items.slice(0, MAX_ARTICLES)
    .map(function(a) {
      const imgUrl = a.image ? baseUrl + '/img?url=' + encodeURIComponent(a.image) : '';
      const img = a.image
        ? '<img src="' + imgUrl + '" alt="" width="240" height="135" style="width:240px;height:135px;border-radius:8px;border:1px solid rgba(0,0,0,0.08);background:#ececf0;display:block">'
        : '';
      const cat = a.category
        ? '<span style="display:inline-flex;align-items:center;padding:2px 8px;border:1px solid rgba(0,0,0,0.1);border-radius:6px;background:#e9ebef;color:#030213;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;font-weight:500">' + a.category.replace(/</g, '&lt;') + '</span>'
        : '';
      const date = formatDate(a.pubDate);
      const mins = a.minutes ? '<span aria-hidden="true">\u2022</span><span>' + a.minutes + ' min read</span>' : '';
      return '<tr><td style="padding:0 0 24px 0;border-bottom:1px solid rgba(0,0,0,0.08)">'
        + '<table cellpadding="0" cellspacing="0" style="width:100%"><tr>'
        + '<td class="img-cell" style="width:240px;padding:0 16px 0 0;vertical-align:top">' + img + '</td>'
        + '<td class="content-cell" style="vertical-align:top">'
        + cat
        + '<h4 style="margin:8px 0 0;font-size:18px;line-height:1.4;font-weight:600"><a href="' + a.link.replace(/"/g, '&quot;') + '" style="color:#030213;text-decoration:none">' + a.title.replace(/</g, '&lt;') + '</a></h4>'
        + '<div style="margin-top:10px;display:flex;align-items:center;gap:10px;font-size:13px;color:#717182;flex-wrap:wrap">'
        + '<span style="display:inline-flex;align-items:center;padding:2px 10px;border:1px solid rgba(0,0,0,0.1);border-radius:999px;background:#ffffff">' + a.creator.replace(/</g, '&lt;') + '</span>'
        + '<time style="color:#717182">' + date.replace(/ /g, '<!-- --> ') + '</time>'
        + mins + '</div></td></tr></table></td></tr>';
    }).join('');

  var now = new Date();
  var headerDate = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  var dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  var issue = String(dayOfYear).padStart(3, '0');

  return '<!DOCTYPE html>'
    + '<html><head><style>@media only screen and (max-width:480px){.img-cell{display:block!important;width:100%!important;padding:0 0 8px 0!important}.img-cell img{width:100%!important;height:auto!important}.content-cell{display:block!important;width:100%!important;padding:0!important}}</style></head>'
    + '<body style="margin:0;padding:0;background:#ffffff;font-family:ui-sans-serif,system-ui,-apple-system,\'Segoe UI\',Roboto,Inter,\'Helvetica Neue\',Arial,sans-serif">'
    + '<table align="center" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;margin:0 auto">'
    // Top rail
    + '<tr><td style="background:#030213;color:#ffffff;padding:8px 24px;font-size:12px">'
    + '<table cellpadding="0" cellspacing="0" style="width:100%"><tr>'
    + '<td style="color:#ffffff;opacity:0.9">' + headerDate + '</td>'
    + '<td style="color:#ffffff;opacity:0.9;text-align:right">Vol. 1, Issue ' + issue + '</td>'
    + '</tr></table></td></tr>'
    // Masthead
    + '<tr><td style="padding:32px 24px 8px;text-align:center">'
    + '<h1 style="font-size:24px;margin:0;color:#030213;font-weight:600;letter-spacing:-0.3px">AI Design Feeds</h1>'
    + '<p style="color:#717182;margin:6px 0 0;font-size:11px;text-transform:uppercase;letter-spacing:0.2em">Design \u00d7 Technology \u00d7 Innovation</p>'
    + '</td></tr>'
    + '<tr><td style="padding:8px 24px">'
    + '<table cellpadding="0" cellspacing="0" style="width:100%">'
    + articles
    + '</table>'
    + '</td></tr>'
    + '<tr><td style="padding:24px;text-align:center;color:#717182;font-size:11px;line-height:1.5;border-top:1px solid rgba(0,0,0,0.08)">'
    + '<a href="' + SITE_URL + '" style="color:#030213">' + SITE_URL + '</a><br/>'
    + '<a href="' + SUBSCRIBE_DOMAIN + '/?unsubscribe={{EMAIL}}" style="color:#030213;font-size:11px">Unsubscribe</a>'
    + '</td></tr>'
    + '</table></body></html>';
}

function buildDigestText(items) {
  const articles = items.slice(0, MAX_ARTICLES)
    .map((a, i) => (i + 1) + '. ' + a.title + '\n   ' + a.link)
    .join('\n\n');
  return 'AI Design Feeds — Curating the best of AI + Design\n\n' + articles + '\n\n' + SITE_URL + '\n\nTo unsubscribe: ' + SUBSCRIBE_DOMAIN + '/?unsubscribe={{EMAIL}}';
}

function formatDate(pubDate) {
  try {
    var d = new Date(pubDate);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch(e) { return ''; }
}

function validImage(url) {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('http://') || url.startsWith('https://');
}

async function fetchArticles() {
  try {
    var res = await fetch(ARTICLES_URL, {
      headers: { 'User-Agent': 'aidesignfeeds-scheduler/1.0' },
    });
    if (res.ok) {
      var data = await res.json();
      var items = (data.articles || [])
        .filter(function(a) { return validImage(a.image); })
        .map(function(a) { return {
          title: a.title,
          link: a.link,
          pubDate: a.date,
          creator: a.source,
          minutes: a.minutes,
          category: a.category,
          image: a.image || '',
        };});
      console.log("[Scheduler] Articles with images: " + items.length);
      return items;
    } else {
      console.error("[Scheduler] Articles fetch failed: " + res.status);
    }
  } catch (err) {
    console.error("[Scheduler] Articles fetch error:", err);
  }
  return [];
}

export default {
  async fetch(request, env) {
    var url = new URL(request.url);

    // Image proxy for email clients
    if (url.pathname === '/img' || url.pathname === '/img/') {
      var imgUrl = url.searchParams.get('url');
      if (!imgUrl) return new Response('Missing url', { status: 400 });
      try {
        var imgRes = await fetch(imgUrl, {
          headers: { 'User-Agent': 'aidesignfeeds-scheduler/1.0' },
          redirect: 'follow',
        });
        if (!imgRes.ok) return new Response('Image fetch failed', { status: 502 });
        var headers = new Headers({
          'content-type': imgRes.headers.get('content-type') || 'image/jpeg',
          'cache-control': 'public, max-age=86400',
        });
        return new Response(imgRes.body, { status: 200, headers });
      } catch (err) {
        return new Response('Image proxy error: ' + err.message, { status: 502 });
      }
    }

    var to = url.searchParams.get('to');
    if (to) {
      var items = await fetchArticles();
      if (items.length === 0) {
        return new Response("No articles", { status: 500 });
      }
      var dry = url.searchParams.get('dry');
      if (dry !== null) {
        return new Response(buildDigestHTML(items, WORKER_URL), { status: 200, headers: { 'content-type': 'text/html;charset=utf-8' } });
      }
      try {
        await sendDigest(items, to, env);
        return new Response("Sent to " + to, { status: 200 });
      } catch (err) {
        console.error("[Scheduler] Manual send error:", err);
        return new Response("Failed: " + err.message, { status: 500 });
      }
    }
    return new Response("AI Design Feeds Scheduler OK", { status: 200 });
  },

  async scheduled(controller, env, ctx) {
    console.log("[Scheduler] Starting daily digest...");

    var items = await fetchArticles();
    if (items.length === 0) {
      console.log("[Scheduler] No articles with images, skipping digest");
      return;
    }

    var subscribers = [];
    try {
      var list = await env.KV.list({ prefix: "sub:" });
      subscribers = list.keys.map(function(k) { return k.name.replace("sub:", ""); });
      console.log("[Scheduler] Subscribers: " + subscribers.length);
    } catch (err) {
      console.error("[Scheduler] KV list error:", err);
      return;
    }

    if (subscribers.length > 0) {
      var sent = 0;
      var failed = 0;
      for (var i = 0; i < subscribers.length; i++) {
        try {
          await sendDigest(items, subscribers[i], env);
          sent++;
        } catch (err) {
          console.error("[Scheduler] Failed sending to " + subscribers[i] + ":", err);
          failed++;
        }
      }
      console.log("[Scheduler] Digest: " + sent + " sent, " + failed + " failed");
    }

    if (env.DEPLOY_HOOK_URL) {
      try {
        var r = await fetch(env.DEPLOY_HOOK_URL, { method: "POST" });
        console.log("[Scheduler] Deploy hook: " + r.status);
      } catch (err) {
        console.error("[Scheduler] Deploy hook error:", err);
      }
    }

    if (env.CACHE_REFRESH_URL && env.CACHE_REFRESH_TOKEN) {
      try {
        var r = await fetch(env.CACHE_REFRESH_URL + "?token=" + env.CACHE_REFRESH_TOKEN, { method: "POST" });
        console.log("[Scheduler] Cache refresh: " + r.status);
      } catch (err) {
        console.error("[Scheduler] Cache refresh error:", err);
      }
    }
  },
};

function sendDigest(items, email, env) {
  var digestHTML = buildDigestHTML(items, WORKER_URL);
  var digestText = buildDigestText(items);
  return env.EMAIL.send({
    to: email,
    from: { email: FROM_EMAIL, name: FROM_NAME },
    subject: "AI Design Feeds \u2014 " + items[0].title,
    html: digestHTML.replace('{{EMAIL}}', encodeURIComponent(email)),
    text: digestText.replace('{{EMAIL}}', encodeURIComponent(email)),
  });
}
