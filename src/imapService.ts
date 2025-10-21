
import imaps from 'imap-simple';
import { simpleParser } from 'mailparser';
import dotenv from 'dotenv';
import { indexEmail } from './esClient';
import { categorizeEmail } from './aiService';
import fetch from 'node-fetch';

dotenv.config();

/**
 * IMAP multi-account real-time sync using imap-simple (which wraps node-imap).
 * - Supports multiple accounts via IMAP_ACCOUNTS env (JSON array) or single account env vars.
 * - Fetches last 30 days of emails on initial sync.
 * - Uses IDLE (node-imap built-in through imap-simple) and listens for 'mail' events for real-time updates.
 * - For every message: parse, categorize (aiService.categorizeEmail), index to Elasticsearch (indexEmail).
 * - If categorized as 'Interested', send Slack notification and POST to webhook URL.
 *
 * Environment variables:
 * - IMAP_ACCOUNTS: optional JSON array of account objects:
 *   [{"id":"acct1","user":"x","password":"y","host":"imap.mail.com","port":993,"tls":true}, ...]
 * - or fallback to single account: IMAP_USER, IMAP_PASS, IMAP_HOST, IMAP_PORT
 * - SLACK_WEBHOOK_URL: optional incoming webhook URL for Slack notifications
 * - WEBHOOK_URL: optional webhook (e.g., webhook.site) to POST when category === 'Interested'
 */

type ImapAccountConfig = {
  id: string;
  user: string;
  password: string;
  host: string;
  port?: number;
  tls?: boolean;
  mailbox?: string; // default 'INBOX'
};

function loadAccounts(): ImapAccountConfig[] {
  const raw = process.env.IMAP_ACCOUNTS;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((a: any, i: number) => ({
          id: a.id || a.user || `acct_${i}`,
          user: a.user,
          password: a.password || a.pass,
          host: a.host,
          port: a.port || 993,
          tls: typeof a.tls === 'boolean' ? a.tls : true,
          mailbox: a.mailbox || 'INBOX'
        }));
      }
    } catch (err) {
      console.warn('Failed to parse IMAP_ACCOUNTS, falling back to single account envs', err);
    }
  }

  if (process.env.IMAP_USER && process.env.IMAP_PASS && process.env.IMAP_HOST) {
    return [{
      id: process.env.IMAP_USER,
      user: process.env.IMAP_USER,
      password: process.env.IMAP_PASS,
      host: process.env.IMAP_HOST,
      port: parseInt(process.env.IMAP_PORT || '993', 10),
      tls: true,
      mailbox: process.env.IMAP_MAILBOX || 'INBOX'
    }];
  }

  return [];
}

async function notifyInterested(email: any) {
  const slackUrl = process.env.SLACK_WEBHOOK_URL;
  const webhookUrl = process.env.WEBHOOK_URL; // e.g., webhook.site URL for testing

  const payload = {
    text: `New *Interested* email from *${email.from || 'unknown'}* - Subject: ${email.subject}
Account: ${email.accountId}
Folder: ${email.folder}
Date: ${email.date}`,
    email
  };

  try {
    if (slackUrl) {
      await fetch(slackUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: payload.text })
      });
      console.log('Slack notified for Interested email');
    }
  } catch (err) {
    console.warn('Failed to send Slack notification', err);
  }

  try {
    if (webhookUrl) {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'interested_email', email })
      });
      console.log('Webhook posted for Interested email');
    }
  } catch (err) {
    console.warn('Failed to POST webhook', err);
  }
}

function thirtyDaysAgoDateString() {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  // IMAP uses date strings like '15-Aug-2023' when passed to SEARCH SINCE
  const day = d.getDate();
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const month = monthNames[d.getMonth()];
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

export async function startImapService() {
  const accounts = loadAccounts();
  if (accounts.length === 0) {
    console.warn('No IMAP accounts configured. Set IMAP_ACCOUNTS or IMAP_USER/IMAP_PASS/IMAP_HOST in env.');
    return;
  }

  for (const acct of accounts) {
    startForAccount(acct).catch(err => {
      console.error(`IMAP service failed for account ${acct.id}`, err);
    });
  }
}

async function startForAccount(acct: ImapAccountConfig) {
  const config = {
    imap: {
      user: acct.user,
      password: acct.password,
      host: acct.host,
      port: acct.port || 993,
      tls: acct.tls !== false,
      authTimeout: 30000,
      tlsOptions: { rejectUnauthorized: false }
    }
  };

  console.log(`Connecting IMAP account ${acct.id} -> ${acct.host}:${acct.port}`);

  // Try to create a persistent connection and listen for new messages
  const connection = await imaps.connect(config);

  connection.on('error', (err: any) => {
    console.error(`IMAP connection error for ${acct.id}`, err);
    // connection will emit 'end'/'close' - we handle reconnect there
  });

  connection.on('close', () => {
    console.warn(`IMAP connection closed for ${acct.id}. Attempting reconnect in 5s...`);
    setTimeout(() => startForAccount(acct).catch(e => console.error('reconnect failed', e)), 5000);
  });

  // Open mailbox (e.g., INBOX)
  await connection.openBox(acct.mailbox || 'INBOX');
  console.log(`Opened mailbox ${acct.mailbox} for ${acct.id}`);

  // Initial sync: fetch the last 30 days of emails
  try {
    const sinceDate = thirtyDaysAgoDateString();
    console.log(`Initial sync for ${acct.id} since ${sinceDate}`);
    const searchCriteria: any[] = ['SINCE', sinceDate];
    // fetch header and body text
    const fetchOptions = { bodies: ['HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID)', 'TEXT'], struct: true };
    const messages = await connection.search(searchCriteria, fetchOptions);
    console.log(`Found ${messages.length} messages for initial sync (${acct.id})`);

    for (const msg of messages) {
      try {
        await handleRawMessage(msg, acct);
      } catch (err) {
        console.warn('Failed to process message during initial sync', err);
      }
    }
  } catch (err) {
    console.warn('Initial sync error for account', acct.id, err);
  }

  // Listen for new mail via node-imap 'mail' event available on connection.imap
  const imap = (connection as any).imap;
  if (imap && typeof imap.on === 'function') {
    imap.on('mail', async (numNewMsgs: number) => {
      console.log(`'mail' event for ${acct.id}: ${numNewMsgs} new messages (will search UNSEEN)`);
      try {
        const searchCriteria = ['UNSEEN'];
        const fetchOptions = { bodies: ['HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID)', 'TEXT'], struct: true };
        const newMsgs = await connection.search(searchCriteria, fetchOptions);
        console.log(`Fetched ${newMsgs.length} new messages for ${acct.id}`);
        for (const msg of newMsgs) {
          try {
            await handleRawMessage(msg, acct);
          } catch (err) {
            console.warn('Error processing new message', err);
          }
        }
      } catch (err) {
        console.warn('Error searching new messages on mail event', err);
      }
    });

    imap.on('error', (err: any) => {
      console.error('node-imap error', err);
    });

    imap.on('close', () => {
      console.log('node-imap closed');
    });
  } else {
    console.warn('imap event emitter not available; real-time updates may not work for', acct.id);
  }

  console.log(`IMAP service started for account ${acct.id}`);
}

/**
 * Convert an imap-simple message to a normalized email object, categorize and index it.
 */
async function handleRawMessage(msg: any, acct: ImapAccountConfig) {
  // msg.parts contains bodies; msg.attributes contains meta like uid, flags
  const parts = msg.parts || [];
  let raw = '';
  for (const p of parts) {
    if (p.which === 'TEXT') {
      raw = p.body || '';
    }
    if (p.which && typeof p.body === 'string' && p.which !== 'TEXT') {
      // header part
    }
  }

  // Fallback: if there's no TEXT part, try to grab entire raw
  if (!raw && msg && msg.parts && msg.parts[0] && msg.parts[0].body) {
    raw = msg.parts[0].body;
  }

  // Use mailparser's simpleParser to parse raw content if available, else extract headers
  let parsed: any = { subject: '', text: '', html: '', from: '', to: '', date: new Date() };
  try {
    const p = await simpleParser(raw || '');
    parsed = p;
  } catch (err) {
    // If parsing fails, try headers from msg which may be present
    try {
      const hdrPart = (msg.parts || []).find((pp: any) => pp.which && pp.which.toLowerCase().includes('header'));
      if (hdrPart && hdrPart.body) {
        parsed.subject = hdrPart.body.subject || '';
        parsed.from = hdrPart.body.from || '';
        parsed.date = hdrPart.body.date ? new Date(hdrPart.body.date) : new Date();
        parsed.text = raw || '';
      } else {
        parsed.text = raw || '';
      }
    } catch (e) {
      parsed.text = raw || '';
    }
  }

  // Construct an ID: prefer message-id header or uid if available
  const id = (parsed.messageId && parsed.messageId.toString()) || (msg.attributes && (msg.attributes.uid || msg.attributes['x-gm-msgid'])) || `${acct.id}_${Date.now()}`;

  const emailObj: any = {
    id: id,
    subject: parsed.subject || '',
    body: (parsed.text || parsed.html || '').toString(),
    date: parsed.date ? new Date(parsed.date).toISOString() : new Date().toISOString(),
    accountId: acct.id,
    folder: acct.mailbox || 'INBOX',
    from: parsed.from ? (parsed.from.text || parsed.from.value?.[0]?.address || parsed.from?.value?.[0]?.name) : undefined,
    to: parsed.to ? (parsed.to.text || parsed.to.value?.map((v:any)=>v.address).join(',')) : undefined,
    raw: raw
  };

  // Categorize using aiService
  try {
    const category = await categorizeEmail(emailObj.body || `${emailObj.subject}
${emailObj.body}`);
    emailObj.aiCategory = category;
  } catch (err) {
    console.warn('AI categorization failed', err);
    emailObj.aiCategory = 'Uncategorized';
  }

  // Index into Elasticsearch
  try {
    await indexEmail(emailObj);
    console.log(`Indexed email ${emailObj.id} account=${emailObj.accountId} category=${emailObj.aiCategory}`);
  } catch (err) {
    console.error('Failed to index email', err);
  }

  // If category is Interested -> notify Slack & webhook
  if (emailObj.aiCategory === 'Interested') {
    try {
      await notifyInterested(emailObj);
    } catch (err) {
      console.warn('Failed to notify Interested', err);
    }
  }
}

export default { startImapService };
