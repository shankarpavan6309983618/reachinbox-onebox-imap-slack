import Imap from 'imap-simple';
import { simpleParser } from 'mailparser';
import dotenv from 'dotenv';

dotenv.config();

const config = {
    imap: {
        user: process.env.IMAP_USER,
        password: process.env.IMAP_PASSWORD,
        host: process.env.IMAP_HOST,
        port: parseInt(process.env.IMAP_PORT || '993', 10),
        tls: process.env.IMAP_TLS === 'true',
        authTimeout: 3000,
    },
};

async function testImap() {
    if (!config.imap.user || !config.imap.password) {
        console.log('IMAP_USER or IMAP_PASSWORD not set in .env');
        return;
    }

    try {
        const connection = await Imap.connect(config);
        await connection.openBox('INBOX');

        console.log('Connected to IMAP inbox. Fetching last 5 emails...');

        const searchCriteria = ['ALL'];
        const fetchOptions = { bodies: ['HEADER.FIELDS (FROM TO SUBJECT DATE)'], struct: true };

        const messages = await connection.search(searchCriteria, fetchOptions);

        for (let i = 0; i < Math.min(5, messages.length); i++) {
            const parts = messages[i].parts;
            const headerPart = parts.find((p: any) => p.which === 'HEADER.FIELDS (FROM TO SUBJECT DATE)');
            console.log('--- Email ---');
            console.log(headerPart?.body);
        }

        await connection.end();
        console.log('IMAP connection closed.');
    } catch (err) {
        console.error('Error connecting to IMAP:', err);
    }
}

testImap();
