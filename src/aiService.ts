import fetch from 'node-fetch';
import dotenv from 'dotenv';
dotenv.config();

const GEMINI_KEY = process.env.GEMINI_API_KEY || '';

export async function categorizeEmail(text: string) {
  // This is a placeholder implementation.
  // In production, call Gemini generateContent with a systemInstruction + responseSchema
  // For now, we do a heuristic fallback:
  const t = (text || '').toLowerCase();
  if (!t) return 'Uncategorized';
  if (t.includes('meeting') || t.includes('schedule')) return 'Meeting Booked';
  if (t.includes('unsubscribe') || t.includes('spam')) return 'Spam';
  if (t.includes('interested') || t.includes('demo') || t.includes('call')) return 'Interested';
  if (t.includes('out of office') || t.includes('oof')) return 'Out of Office';
  return 'Not Interested';
}

// Example stub for calling Gemini (uncomment and implement as needed)
async function callGeminiAPI(prompt: string) {
  if (!GEMINI_KEY) throw new Error('GEMINI_API_KEY missing');
  // implement actual API call based on Gemini docs
}
