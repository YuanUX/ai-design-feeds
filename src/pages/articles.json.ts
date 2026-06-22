import { fetchEntries, type JSONEntry } from '../lib/feeds';

export async function GET() {
  const entries = await fetchEntries();
  const json: JSONEntry[] = entries.map(e => ({
    title: e.title,
    link: e.link,
    date: e.date.toISOString(),
    source: e.source,
    image: e.image || null,
    category: e.category || null,
    summary: e.summary || null,
    minutes: e.minutes || null,
  }));

  return new Response(JSON.stringify({ articles: json, count: json.length }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
