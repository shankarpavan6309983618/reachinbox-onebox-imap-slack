import express from 'express';
import { searchEmails } from '../esClient';
const router = express.Router();

router.get('/', async (req, res) => {
  const page = parseInt((req.query.page as string) || '1', 10);
  const perPage = parseInt((req.query.perPage as string) || '20', 10);
  const account = req.query.account as string | undefined;
  const folder = req.query.folder as string | undefined;
  // basic fetch all (no search)
  const result = await searchEmails('', account, folder, page, perPage);
  res.json(result.hits);
});

router.get('/search', async (req, res) => {
  const q = req.query.q as string || '';
  const account = req.query.account as string | undefined;
  const folder = req.query.folder as string | undefined;
  const page = parseInt((req.query.page as string) || '1', 10);
  const perPage = parseInt((req.query.perPage as string) || '20', 10);
  const result = await searchEmails(q, account, folder, page, perPage);
  res.json(result.hits);
});

// POST /api/emails/:id/suggest-reply - stubbed
router.post('/:id/suggest-reply', async (req, res) => {
  // In a real impl: fetch email, create embedding for email text, query qdrant, assemble prompt, call Gemini.
  res.json({ suggestedReply: 'This is a stubbed suggested reply. Integrate Gemini + RAG for full behavior.' });
});

export default router;
