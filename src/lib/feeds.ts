export type Entry = {
  title: string;
  link: string;
  date: Date;
  source: string;
  image?: string | null;
  category?: string | null;
  summary?: string | null;
  minutes?: number | null;
};

export type JSONEntry = {
  title: string;
  link: string;
  date: string;
  source: string;
  image: string | null;
  category: string | null;
  summary: string | null;
  minutes: number | null;
};

const CACHE_API = 'https://cache.aidesignfeeds.com/api/articles';

const FEEDS = [
  { name: 'UX Collective', url: 'https://uxdesign.cc/feed' },
  { name: 'A List Apart', url: 'https://alistapart.com/main/feed/' },
  { name: 'Sidebar.io', url: 'https://sidebar.io/feed.xml' },
  { name: 'UX Planet', url: 'https://uxplanet.org/feed' },
  { name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml' },
  { name: 'MIT Technology Review – AI', url: 'https://www.technologyreview.com/feed/topic/artificial-intelligence/' },
  { name: 'Google Research', url: 'https://blog.research.google/feeds/posts/default?alt=rss' },
  { name: 'Meta AI', url: 'https://ai.meta.com/blog/rss/' },
  { name: 'DeepLearning.AI', url: 'https://www.deeplearning.ai/blog/feed/' },
  { name: 'AssemblyAI Blog', url: 'https://www.assemblyai.com/blog/rss/' },
  { name: 'Figma Blog', url: 'https://www.figma.com/blog/feed.xml' },
  { name: 'Wired AI', url: 'https://www.wired.com/feed/tag/ai/latest/rss' },
  { name: 'The Verge – AI', url: 'https://www.theverge.com/rss/ai/index.xml' },
  { name: 'TechCrunch – AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { name: 'Ars Technica – AI', url: 'https://feeds.arstechnica.com/arstechnica/ai' },
  { name: 'Designer News', url: 'https://www.designernews.co/stories.rss' },
  { name: 'Stability AI Blog', url: 'https://stability.ai/blog/rss.xml' },
  { name: 'Superhuman Blog', url: 'https://blog.superhuman.com/rss/' },
  { name: 'Linear Blog', url: 'https://linear.app/blog/feed.xml' },
  { name: 'Notion Blog', url: 'https://www.notion.so/blog/rss.xml' },
  { name: 'Smashing Magazine', url: 'https://www.smashingmagazine.com/feed/' },
  { name: 'CSS-Tricks', url: 'https://css-tricks.com/feed/' },
];

export async function fetchEntries(): Promise<Entry[]> {
  const cached = await fetchFromCache();
  if (cached) return cached.filter(e => validImage(e.image));

  const { default: Parser } = await import('rss-parser');
  const parser = new Parser({
    timeout: 10000,
    headers: { 'User-Agent': 'aidesignfeeds.com' },
  });

  const arrays = await Promise.all(FEEDS.map(f => (async () => {
    try {
      const feed = await parser.parseURL(f.url);
      return (feed.items || []).map(item => ({
        title: (item.title || 'Untitled').trim(),
        link: normalizeUrl(item.link || '#'),
        date: parseDate(item),
        source: f.name,
        image: pickImage(item),
        category: firstCategory(item) || sourceCategory(f.name),
        summary: clampWords(textOnly(item.contentSnippet || item.summary || item['content:encoded'] || item.content || ''), 45),
        minutes: estimateMinutes(item.contentSnippet || item.summary || ''),
      }));
    } catch {
      return [];
    }
  })()));

  const all = arrays.flat();
  all.sort((a, b) => +b.date - +a.date);

  // Fetch OG images for top articles
  const top = all.slice(0, 15);
  await Promise.all(top.map(async e => {
    if (e.image) return;
    try {
      const og = await fetchOGImage(e.link);
      if (og) e.image = og;
    } catch {}
  }));

  return all.filter(e => validImage(e.image)).slice(0, 100);
}

// Reject non-image media (e.g. CSS-Tricks ships .mp4/.mov in <enclosure>)
function isLikelyImage(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.split(/[?#]/)[0].toLowerCase();
  return !/\.(mp4|m4v|mov|webm|mkv|avi|mpg|mpeg|mp3|wav|ogg|oga|m4a|pdf|zip)$/.test(clean);
}

function validImage(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  if (!(url.startsWith('http://') || url.startsWith('https://'))) return false;
  return isLikelyImage(url);
}

async function fetchFromCache(): Promise<Entry[] | null> {
  try {
    const res = await fetch(CACHE_API, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data: { articles: JSONEntry[] } = await res.json();
    if (!data.articles?.length) return null;
    return data.articles.map(a => ({ ...a, date: new Date(a.date) }));
  } catch {
    return null;
  }
}

function textOnly(htmlOrText: string | undefined): string {
  if (!htmlOrText) return '';
  let txt = htmlOrText.replace?.(/<[^>]+>/g, '') ?? htmlOrText;
  txt = txt.replace(/\s+/g, ' ').trim();
  txt = txt.replace(/Continue reading.*$/i, '').trim();
  return txt;
}

function clampWords(s: string, max = 45): string {
  if (!s) return '';
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length <= max) return s;
  return parts.slice(0, max).join(' ') + '…';
}

function normalizeUrl(raw?: string | null) {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','utm_id','gclid','fbclid','igshid'].forEach(p => u.searchParams.delete(p));
    if (u.pathname !== '/' && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
    return u.toString();
  } catch {
    return raw || '';
  }
}

function parseDate(item: any): Date {
  const cands = [item.isoDate, item.pubDate, item.updated, item.published, item?.dc?.date].filter(Boolean);
  for (const d of cands) {
    const dt = new Date(d);
    if (!isNaN(+dt)) return dt;
  }
  return new Date(0);
}

function firstCategory(item: any): string | null {
  const cats = Array.isArray(item.categories) ? item.categories : (item.category ? [item.category] : []);
  if (!cats?.length) return null;
  return String(cats[0]).trim() || null;
}

function sourceCategory(source: string): string | null {
  const map: Record<string, string> = {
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
    'Designer News': 'Design',
    'Stability AI Blog': 'AI',
    'Superhuman Blog': 'Product-Design',
    'Linear Blog': 'Product-Design',
    'Notion Blog': 'Product-Design',
    'Smashing Magazine': 'Engineering',
    'CSS-Tricks': 'Engineering',
  };
  for (const [key, cat] of Object.entries(map)) {
    if (source.startsWith(key)) return cat;
  }
  return null;
}

function estimateMinutes(text: string | undefined): number | null {
  if (!text) return null;
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220)) || 1;
}

function pickImage(item: any): string | null {
  const candidates = [
    item.enclosure?.url,
    item['media:content']?.url || item['media:content']?.$?.url,
    item['media:thumbnail']?.url || item['media:thumbnail']?.$?.url,
  ];
  const media = candidates.find(isLikelyImage);
  if (media) return media;
  const html = item['content:encoded'] || item.content || '';
  const match = typeof html === 'string' ? html.match(/<img[^>]+src=["']([^"']+)["']/i) : null;
  if (match?.[1] && isLikelyImage(match[1])) return match[1];
  return null;
}

function resolveUrl(base: string, candidate?: string | null) {
  try { return candidate ? new URL(candidate, base).toString() : null; } catch { return null; }
}

async function fetchOGImage(pageUrl: string): Promise<string | null> {
  try {
    const res = await fetch(pageUrl, {
      headers: { 'User-Agent': 'aidesignfeeds.com' },
      signal: AbortSignal.timeout(5000),
      redirect: 'follow',
    });
    if (!res.ok) return null;
    const html = await res.text();
    const grab = (prop: string, attr = 'property') => {
      const re = new RegExp(`<meta[^>]+${attr}=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i');
      const m = html.match(re);
      return m?.[1] || null;
    };
    const candidates = [grab('og:image'), grab('twitter:image', 'name')].filter(Boolean);
    if (!candidates.length) return null;
    return resolveUrl(pageUrl, candidates[0]);
  } catch {
    return null;
  }
}
