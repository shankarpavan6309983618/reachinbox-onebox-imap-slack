import fetch from 'node-fetch';
import dotenv from 'dotenv';
dotenv.config();
const QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';

export async function createCollection(name: string, vectorSize = 1536) {
  const url = `${QDRANT_URL}/collections/${encodeURIComponent(name)}`;
  const body = { vectors: { size: vectorSize, distance: 'Cosine' } };
  await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

export async function upsertPoints(collection: string, points: any[]) {
  const url = `${QDRANT_URL}/collections/${encodeURIComponent(collection)}/points?wait=true`;
  await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ points }) });
}

export async function searchCollection(collection: string, vector: number[], top = 3) {
  const url = `${QDRANT_URL}/collections/${encodeURIComponent(collection)}/points/search`;
  const body = { vector, limit: top };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return res.json();
}
