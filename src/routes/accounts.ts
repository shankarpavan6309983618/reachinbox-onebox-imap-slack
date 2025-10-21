import express from 'express';
const router = express.Router();

// stub: return accounts configured via env
router.get('/', (req, res) => {
  const accounts = [];
  if (process.env.IMAP_USER) {
    accounts.push({ id: process.env.IMAP_USER, provider: 'IMAP' });
  }
  res.json({ accounts });
});

export default router;
