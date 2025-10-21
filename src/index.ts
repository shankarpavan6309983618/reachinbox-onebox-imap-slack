import express from 'express';
import dotenv from 'dotenv';
import bodyParser from 'body-parser';
import { initElastic } from './esClient';
import imapService from './imapService';
import accountsRouter from './routes/accounts';
import emailsRouter from './routes/emails';

dotenv.config();
const app = express();
app.use(bodyParser.json());

const PORT = process.env.PORT || 3000;

app.use('/api/accounts', accountsRouter);
app.use('/api/emails', emailsRouter);

async function start() {
  try {
    await initElastic();
  } catch (err) {
    console.error('Elasticsearch init failed (make sure ES is running at ELASTIC_HOST)', err);
  }

  // start IMAP service (will no-op if no accounts configured)
  try {
    await imapService.startImapService();
  } catch (err) {
    console.error('Failed to start IMAP service', err);
  }

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

start();
