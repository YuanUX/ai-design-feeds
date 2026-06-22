const FEEDS = [
  { name: 'UX Collective', url: 'https://uxdesign.cc/feed' },
  { name: 'A List Apart', url: 'https://alistapart.com/main/feed/' },
  { name: 'Sidebar.io', url: 'https://sidebar.io/feed.xml' },
  { name: 'UX Planet', url: 'https://uxplanet.org/feed' },
  { name: 'Designer News', url: 'https://www.designernews.co/stories.rss' },
  { name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml' },
  { name: 'MIT Technology Review – AI', url: 'https://www.technologyreview.com/feed/topic/artificial-intelligence/' },
  { name: 'Stability AI Blog', url: 'https://stability.ai/blog/rss.xml' },
  { name: 'Google Research', url: 'https://blog.research.google/feeds/posts/default?alt=rss' },
  { name: 'Meta AI', url: 'https://ai.meta.com/blog/rss/' },
  { name: 'DeepLearning.AI', url: 'https://www.deeplearning.ai/blog/feed/' },
  { name: 'AssemblyAI Blog', url: 'https://www.assemblyai.com/blog/rss/' },
  { name: 'Figma Blog', url: 'https://www.figma.com/blog/feed.xml' },
  { name: 'Superhuman Blog', url: 'https://blog.superhuman.com/rss/' },
  { name: 'Linear Blog', url: 'https://linear.app/blog/feed.xml' },
  { name: 'Notion Blog', url: 'https://www.notion.so/blog/rss.xml' },
  { name: 'Wired AI', url: 'https://www.wired.com/feed/tag/ai/latest/rss' },
  { name: 'The Verge – AI', url: 'https://www.theverge.com/rss/ai/index.xml' },
  { name: 'TechCrunch – AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { name: 'Ars Technica – AI', url: 'https://feeds.arstechnica.com/arstechnica/ai' },
  { name: 'Smashing Magazine', url: 'https://www.smashingmagazine.com/feed/' },
  { name: 'CSS-Tricks', url: 'https://css-tricks.com/feed/' },
];

const REFRESH_INTERVAL = 3600;

function textOnly(htmlOrText) {
  if (!htmlOrText) return '';
  let txt = htmlOrText.replace?.(/<[^>]+>/g, '') ?? htmlOrText;
  txt = txt.replace(/\s+/g, ' ').trim();
  txt = txt.replace(/Continue reading.*$/i, '').trim();
  return txt;
}

function clampWords(s, max = 45) {
  if (!s) return '';
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length <= max) return s;
  return parts.slice(0, max).join(' ') + '…';
}

function estimateMinutes(text) {
  if (!text) return null;
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220)) || 1;
}

// Reject non-image media (e.g. CSS-Tricks ships .mp4/.mov in <enclosure>)
function isLikelyImage(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.split(/[?#]/)[0].toLowerCase();
  return !/\.(mp4|m4v|mov|webm|mkv|avi|mpg|mpeg|mp3|wav|ogg|oga|m4a|pdf|zip)$/.test(clean);
}

function validImage(url) {
  if (!url || typeof url !== 'string') return false;
  if (!(url.startsWith('http://') || url.startsWith('https://'))) return false;
  return isLikelyImage(url);
}

function sourceCategory(source) {
  const map = {
    'UX Collective': 'UX',
    'UX Planet': 'UX',
    'A List Apart': 'Design',
    'Figma Blog': 'Design',
    'Sidebar.io': 'UI',
    'Hugging Face Blog': 'AI',
    'DeepLearning.AI': 'AI',
    'AssemblyAI Blog': 'AI',
    'Google Research': 'AI',
    'Meta AI': 'AI',
    'MIT Technology Review': 'AI',
    'Wired AI': 'AI',
    'The Verge': 'AI',
    'TechCrunch': 'AI',
    'Ars Technica': 'AI',
    'Stability AI Blog': 'AI',
    'Designer News': 'Design',
    'Superhuman Blog': 'Product-Design',
    'Linear Blog': 'Product-Design',
    'Notion Blog': 'Product-Design',
    'Smashing Magazine': 'Engineering',
    'CSS-Tricks': 'Engineering',
  };
  for (const [key, cat] of Object.entries(map)) {
    if (source.startsWith(key)) return cat;
  }
  return '';
}

async function parseRssFeed(url, source) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'aidesignfeeds.com (Cache Worker)' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const xml = await res.text();

    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
      const xmlItem = match[1];

      const title = xmlItem.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '';
      const link = xmlItem.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1]?.trim() || '';

      if (!title && !link) continue;

      const rawDesc = xmlItem.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';
      const cleaned = textOnly(rawDesc.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/, '$1'));
      const summary = clampWords(cleaned, 45);

      const enclosureMatch = xmlItem.match(/<enclosure[^>]+url=["']([^"']+)["']/i);
      const mediaContentMatch = xmlItem.match(/<media:content[^>]+url=["']([^"']+)["']/i);
      const mediaThumbMatch = xmlItem.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
      // pick the first candidate that's actually an image; skip video/audio enclosures
      const image = [enclosureMatch?.[1], mediaContentMatch?.[1], mediaThumbMatch?.[1]]
        .find(isLikelyImage) || null;

      const dateStr = xmlItem.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1]
        || xmlItem.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/i)?.[1]
        || '';

      const categoryRaw = xmlItem.match(/<category[^>]*>([\s\S]*?)<\/category>/i)?.[1]?.trim() || '';
      const categoryMatch = textOnly(categoryRaw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
      const category = categoryMatch || sourceCategory(source);

      items.push({
        title,
        link,
        date: dateStr ? new Date(dateStr).toISOString() : new Date(0).toISOString(),
        source,
        image: image || null,
        summary,
        minutes: estimateMinutes(cleaned),
        category,
      });
    }

    return items;
  } catch {
    return [];
  }
}

async function fetchOGImage(pageUrl) {
  try {
    const res = await fetch(pageUrl, {
      headers: { 'User-Agent': 'aidesignfeeds.com (Cache Worker)' },
      signal: AbortSignal.timeout(5000),
      redirect: 'follow',
    });
    if (!res.ok) return null;
    const html = await res.text();
    const grab = (prop, attr = 'property') => {
      const re = new RegExp(`<meta[^>]+${attr}=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i');
      const m = html.match(re);
      return m?.[1] || null;
    };
    return grab('og:image') || grab('twitter:image', 'name') || null;
  } catch {
    return null;
  }
}

async function refreshArticles(env) {
  const lastRefresh = await env.ARTICLES.get('last_refresh', 'json');
  if (lastRefresh && (Date.now() - lastRefresh) < REFRESH_INTERVAL * 1000) {
    return;
  }

  const allArrays = await Promise.all(FEEDS.map(f => parseRssFeed(f.url, f.name)));
  const seen = new Set();
  const all = allArrays
    .flat()
    .filter(e => e.link && e.link !== '#')
    .filter(e => {
      const key = `${e.title.toLowerCase()}::${e.link}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  let entries = all.slice(0, 200);

  // Fetch OG images for articles missing one (limit to 30 per refresh)
  let ogFetched = 0;
  const OG_CAP = 30;
  entries = await Promise.all(entries.map(async (e) => {
    if (e.image || ogFetched >= OG_CAP) return e;
    const og = await fetchOGImage(e.link);
    ogFetched++;
    return { ...e, image: og || e.image };
  }));

  entries = entries.filter(e => validImage(e.image));

  await env.ARTICLES.put('articles', JSON.stringify(entries), { expirationTtl: 86400 });
  await env.ARTICLES.put('last_refresh', JSON.stringify(Date.now()), { expirationTtl: 86400 });
  await env.ARTICLES.put('last_refresh_time', new Date().toISOString(), { expirationTtl: 86400 });

  return entries;
}

async function handleRead(request, url, env, ctx) {
  const articleUrl = url.searchParams.get('url');
  if (!articleUrl) {
    return new Response('Missing url parameter', { status: 400 });
  }

  const domain = env.DOMAIN || 'aidesignfeeds.com';

  // Try to get cached metadata from KV
  const articles = await env.ARTICLES.get('articles', 'json') || [];
  const article = Array.isArray(articles)
    ? articles.find(a => a.link === articleUrl)
    : null;

  const pageTitle = article?.title || 'Article';
  const pageImage = article?.image || '';
  const pageSummary = article?.summary || '';
  const pageSource = article?.source || '';

  const readerHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pageTitle} — AI Design Feeds</title>
<meta property="og:title" content="${pageTitle.replace(/"/g, '&quot;')}">
<meta property="og:description" content="${pageSummary.replace(/"/g, '&quot;')}">
${pageImage ? `<meta property="og:image" content="${pageImage.replace(/"/g, '&quot;')}">` : ''}
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8f8fa; color: #222; }
  .top-bar { background: #030213; color: #fff; padding: 12px 24px; display: flex; align-items: center; gap: 16px; font-size: 14px; }
  .top-bar a { color: #fff; text-decoration: none; }
  .top-bar a:hover { text-decoration: underline; }
  .top-bar .site-name { font-weight: 600; }
  .top-bar .spacer { flex: 1; }
  .top-bar .original-link { font-size: 13px; opacity: 0.8; }
  .card { max-width: 720px; margin: 40px auto; padding: 32px; background: #fff; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); text-align: center; }
  .card img { max-width: 100%; border-radius: 8px; margin-bottom: 20px; max-height: 300px; object-fit: cover; }
  .card h1 { font-size: 24px; line-height: 1.3; margin-bottom: 12px; }
  .card .source { display: inline-block; padding: 4px 12px; background: #f0f0f5; border-radius: 20px; font-size: 13px; color: #555; margin-bottom: 16px; }
  .card p { color: #555; line-height: 1.6; margin-bottom: 24px; }
  .card .btn { display: inline-block; padding: 12px 32px; background: #030213; color: #fff; border-radius: 40px; font-weight: 600; text-decoration: none; }
  .card .btn:hover { opacity: 0.9; }
</style>
</head>
<body>
  <div class="top-bar">
    <a href="https://${domain}" class="site-name">AI Design Feeds</a>
    <span class="spacer"></span>
    <a href="${articleUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" class="original-link">Open original →</a>
  </div>
  <div class="card">
    ${pageImage ? `<img src="${pageImage.replace(/"/g, '&quot;')}" alt="" loading="eager" />` : ''}
    ${pageSource ? `<div class="source">${pageSource}</div>` : ''}
    <h1>${pageTitle}</h1>
    ${pageSummary ? `<p>${pageSummary}</p>` : ''}
    <a class="btn" href="${articleUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">Continue Reading →</a>
  </div>
</body>
</html>`;

  const response = new Response(readerHtml, {
    headers: {
      'content-type': 'text/html;charset=utf-8',
      'cache-control': 'public, s-maxage=3600, max-age=3600',
    },
  });

  ctx.waitUntil(
    caches.default.put(new Request(url.toString()), response.clone())
  );

  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'content-type, authorization',
          'access-control-max-age': '86400',
        },
      });
    }

    // GET /api/articles — return cached articles from KV
    if (path === '/api/articles' && request.method === 'GET') {
      const articles = await env.ARTICLES.get('articles', 'json');
      const count = Array.isArray(articles) ? articles.length : 0;
      const lastRefresh = await env.ARTICLES.get('last_refresh_time');
      return new Response(JSON.stringify({ articles: articles || [], count, lastRefresh }), {
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': '*',
          'cache-control': 'public, s-maxage=600, max-age=600',
        },
      });
    }

    // POST /api/refresh — fetch RSS feeds, update KV
    if (path === '/api/refresh' && request.method === 'POST') {
      const token = url.searchParams.get('token');
      if (token !== env.REFRESH_TOKEN) {
        return new Response('Unauthorized', { status: 401 });
      }
      ctx.waitUntil(refreshArticles(env));
      return new Response('Refreshing...');
    }

    // GET /read — cached reader page for article
    if (path === '/read' && request.method === 'GET') {
      return handleRead(request, url, env, ctx);
    }

    // Health check
    if (path === '/' || path === '/health') {
      return new Response('AI Design Feeds Cache Worker OK', { status: 200 });
    }

    return new Response('Not found', { status: 404 });
  },

  async scheduled(controller, env, ctx) {
    await refreshArticles(env);
  },
};
