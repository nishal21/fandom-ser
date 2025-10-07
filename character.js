import NodeCache from 'node-cache';
import { FandomScraper } from 'fandomscraper';

// Simple in-memory TTL cache shared across lambda warm instances
const cache = new NodeCache({ stdTTL: 60 * 60 * 24 }); // 24h

// Rate guard per IP (best-effort in serverless environment)
const lastRequestAt = new Map();
const MIN_MS_BETWEEN = 250; // 4 reqs/sec per IP

const scraperInstances = new Map();

const getScraper = (wiki = 'anime', lang = 'en') => {
  const key = `${wiki}:${lang}`;
  if (!scraperInstances.has(key)) {
    const s = new FandomScraper(wiki, { lang });
    scraperInstances.set(key, s);
  }
  return scraperInstances.get(key);
};

export default async function handler(req, res) {
  try {
    // Vercel passes a Node request/response; ip detection best-effort
    const ip = req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const last = lastRequestAt.get(ip) || 0;
    const now = Date.now();
    if (now - last < MIN_MS_BETWEEN) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    lastRequestAt.set(ip, now);

    const { name, wiki = 'anime', lang = 'en' } = req.query || {};
    if (!name) {
      res.status(400).json({ error: 'name is required' });
      return;
    }

    const cacheKey = `fandom:${wiki}:${lang}:${name}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.setHeader('x-cache', 'HIT');
      res.json(cached);
      return;
    }

    let images = [];
    try {
      const scraper = getScraper(wiki, lang);
      const result = await scraper.findByName(name, { base64: false, withId: true }).attr('images').exec();
      images = (result && result.data && result.data.images) ? result.data.images : [];
    } catch (innerErr) {
      // Handle known invalid wiki error from fandomscraper gracefully
      const msg = String(innerErr || '');
      if (msg.toLowerCase().includes('invalid wiki')) {
        res.status(400).json({ error: 'invalid_wiki', details: msg, hint: 'Omit the `wiki` query or pass a specific fandom wiki subdomain (for example: `naruto`, `one-piece`).'});
        return;
      }
      // rethrow other errors to outer handler
      throw innerErr;
    }

    const payload = { name, images };
    cache.set(cacheKey, payload);
    res.setHeader('x-cache', 'MISS');
    res.json(payload);
  } catch (err) {
    console.error('api/fandom/character error', err);
    res.status(500).json({ error: 'internal_error', details: String(err) });
  }
}
