import { Client } from '@elastic/elasticsearch';

export const client = new Client({
  node: process.env.ELASTIC_HOST || 'http://localhost:9200',
});

export async function initElastic() {
  const indexName = 'emails';
  try {
    const existsResp = await client.indices.exists({ index: indexName });
    const exists = (existsResp && (typeof existsResp === 'object') && ('body' in existsResp)) ? (existsResp as any).body : existsResp;
    if (!exists) {
      await client.indices.create({
        index: indexName,
        mappings: {
          properties: {
            subject: { type: 'text' },
            body: { type: 'text' },
            accountId: { type: 'keyword' },
            folder: { type: 'keyword' },
            date: { type: 'date' },
            aiCategory: { type: 'keyword' },
          },
        },
      });
      console.log(`Created index ${indexName}`);
    } else {
      console.log(`Index ${indexName} already exists, skipping creation`);
    }
  } catch (err) {
    console.error('Error checking/creating index', err);
    throw err;
  }
}

/**
 * Index a parsed email object into Elasticsearch
 * email: { id, subject, body, date, accountId, folder, aiCategory }
 */
export async function indexEmail(email: any) {
  const indexName = 'emails';
  await client.index({
    index: indexName,
    id: email.id,
    body: {
      subject: email.subject,
      body: email.body,
      accountId: email.accountId,
      folder: email.folder,
      date: email.date,
      aiCategory: email.aiCategory,
      raw: email.raw || null
    },
    refresh: 'wait_for'
  });
}

/**
 * Search emails with optional filters and pagination
 */
export async function searchEmails(q = '', account?: string, folder?: string, page = 1, perPage = 20) {
  const indexName = 'emails';
  const from = (page - 1) * perPage;
  const must: any[] = [];
  if (q && q.trim().length > 0) {
    must.push({
      multi_match: {
        query: q,
        fields: ['subject^3', 'body']
      }
    });
  } else {
    must.push({ match_all: {} });
  }
  if (account) {
    must.push({ term: { accountId: account } });
  }
  if (folder) {
    must.push({ term: { folder } });
  }

  const resp = await client.search({
    index: indexName,
    from,
    size: perPage,
    body: {
      query: {
        bool: {
          must
        }
      },
      sort: [{ date: { order: 'desc' } }]
    }
  });

  const hits = (resp && (resp as any).hits && (resp as any).hits.hits) ? (resp as any).hits.hits : [];
  const total = (resp && (resp as any).hits && (resp as any).hits.total) ? (resp as any).hits.total : 0;
  return { hits: hits.map((h: any) => ({ id: h._id, ...h._source })), total };
}

export default client;
