# reachinbox-onebox

**What this repo contains (scaffolded):**
- IMAP IDLE service scaffold (`src/imapService.ts`) using `node-imap`
- Elasticsearch indexing (`src/esClient.ts`) using `@elastic/elasticsearch`
- Simple AI integration module (`src/aiService.ts`) with Gemini placeholders
- Qdrant client scaffold (`src/qdrantClient.ts`) (uses REST)
- Express API (`src/index.ts` + `src/routes/*`)
- Minimal frontend (`frontend/index.html`) using React via CDN for demo
- Docker compose for Elasticsearch + Qdrant (`docker-compose.yml`)

## Quick start (local development)

1. Copy `.env.example` to `.env` and update variables.
2. Start Docker services (Elasticsearch + Qdrant):
   ```bash
   docker-compose up -d
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Run in dev mode:
   ```bash
   npm run dev
   ```

## Notes & Limitations (what's scaffolded vs. production-ready)

- The project is scaffolded and provides working examples for each phase described in your spec.
- Gemini integration uses a placeholder and expects `process.env.GEMINI_API_KEY`.
- IMAP code demonstrates IDLE usage and reconnect logic, but you'll need to supply valid IMAP credentials.
- Qdrant usage is via REST; some helper functions are scaffolded.
- For simplicity the frontend is a single-file React app using CDN and talks to Express endpoints.

## File map
- `src/imapService.ts` - IMAP connection, initial sync + IDLE listener
- `src/esClient.ts` - Elasticsearch index creation + indexing helper
- `src/aiService.ts` - Calls to Gemini API (placeholder)
- `src/qdrantClient.ts` - Vector store helpers (upsert + search)
- `src/index.ts` - Express app wiring and routes
- `frontend/index.html` - Simple UI to list/search emails and request suggested replies

## How to package into a ZIP
This repository is provided as a downloadable ZIP in the release generated with this assistant.
