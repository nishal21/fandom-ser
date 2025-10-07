# Fandom Service

Small Express microservice that uses `fandomscraper` to fetch character image URLs from Fandom wikis.

Usage:

1. Install deps:

```bash
cd fandom-service
npm install
```markdown
# Fandom Service

Small Express microservice that uses `fandomscraper` to fetch character image URLs from Fandom wikis.

Usage:

1. Install deps:

```bash
cd fandom-service
npm install
```

2. Run service:

```bash
npm run start
```

3. API:

GET /api/fandom/character?name=Naruto&wiki=naruto&lang=en

Response: { name, images: [ ...urls ] }

This service caches results for 24 hours.

Notes:
- During a previous deployment we saw `npm install` fail on Vercel due to an invalid pinned dependency `node-fetch@^3.4.2` in this folder's `package.json`. That dependency was unused by the service and has been removed.
- If you run into install errors on CI/CD, try deleting `node_modules` and `package-lock.json` in the `fandom-service` folder and running `npm install` again.

``` 
