import express from 'express';
import NodeCache from 'node-cache';
import cors from 'cors';
import { FandomScraper } from 'fandomscraper';

const app = express();
app.use(cors());
app.use(express.json());

const cache = new NodeCache({ stdTTL: 60 * 60 * 24 }); // 24h cache

// Simple rate limiter per IP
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

app.get('/api/fandom/character', async (req, res) => {
  try {
    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const last = lastRequestAt.get(ip) || 0;
    const now = Date.now();
    if (now - last < MIN_MS_BETWEEN) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    lastRequestAt.set(ip, now);

    const name = req.query.name;
    const wiki = req.query.wiki || 'anime';
    const lang = req.query.lang || 'en';
    if (!name) return res.status(400).json({ error: 'name is required' });

    const cacheKey = `fandom:${wiki}:${lang}:${name}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json(cached);

    const scraper = getScraper(wiki, lang);

    // Use findByName with limited fields to get images
    const result = await scraper.findByName(name, { base64: false, withId: true }).attr('images').exec();
    // result.data may include images
    const images = (result && result.data && result.data.images) ? result.data.images : [];

    const payload = { name, images };
    cache.set(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    console.error('Fandom service error', err);
    res.status(500).json({ error: 'internal_error', details: String(err) });
  }
});

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => console.log(`Fandom service listening on ${PORT}`));
