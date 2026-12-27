// Emails a person the private link to their full Lead the Room Check-up report, one-to-one (SendFox transactional email).
// Runs at every finish, so retakes get an email too. The answers travel inside the link.
// Netlify environment variables: SENDFOX_API_KEY (already set on this site for the mini course: the newer SendFox account), MAIL_FROM (an address on a domain verified in SendFox).
const crypto = require('crypto');

const PATH = '/checkup/';
const SUBJECT = 'Your Lead the Room report (and one thing to try)';
const LINK_LINE = "Here's your report:";
const PARAS = [
  "It's tempting to go straight to your crosses and feel bad about them. Try this instead:",
  "Pick one statement you'd like to answer differently a month from now.",
  'Then do one small thing about it in your next meeting.',
  'One question: which statement did you pick? Hit reply and tell us.',
  "Over the coming weeks, we'll send you short, practical ideas on leading the rooms that matter.",
  'Jason and Michele'
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE = /^([0-9a-z]{1,3})-([0-9a-z]{1,4})$/;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function buildEmail(link) {
  const p = html => '<p style="margin:0 0 16px">' + html + '</p>';
  return {
    subject: SUBJECT,
    html: '<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1C1A1D;max-width:560px">' +
      p('Hi,') + p(esc(LINK_LINE) + ' <strong><a href="' + esc(link) + '">Open my full report</a></strong>') + PARAS.map(t => p(esc(t))).join('') + '</div>',
    text: ['Hi,', LINK_LINE + ' ' + link, ...PARAS].join('\n\n')
  };
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed.' });
  let body;
  try { body = JSON.parse(event.body) || {}; } catch { return reply(400, { error: 'Invalid request.' }); }
  const email = String(body.email || '').trim().slice(0, 200);
  if (!EMAIL.test(email)) return reply(400, { error: 'Please enter a valid email address.' });
  const code = String(body.code || '').trim().toLowerCase(), m = CODE.exec(code);
  if (!m || parseInt(m[1], 36) >= 4096) return reply(400, { error: 'There is no report to send.' });
  const key = process.env.SENDFOX_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) return reply(500, { error: 'Email reports are not set up yet.' });

  // URL is set by Netlify. The link always points at this site's own page, never at an address the caller sends.
  const link = String(process.env.URL || '').replace(/\/$/, '') + PATH + '?r=' + code;
  // One check-up sends once, so a double tap doesn't send two. A retake has a new id, so it sends again.
  const id = String(body.id || '').replace(/[^0-9a-z]/gi, '').slice(0, 20);
  const once = crypto.createHash('sha256').update(email.toLowerCase() + code + id).digest('hex');
  try {
    const res = await fetch('https://api.sendfox.com/transactional/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': once },
      body: JSON.stringify({ from, to: [email], ...buildEmail(link) })
    });
    if (res.ok) return reply(200, { success: true });
    console.error('SendFox refused the report (' + res.status + '): ' + (await res.text()).slice(0, 300));
    return reply(502, { error: 'The report could not be sent.' });
  } catch { return reply(502, { error: 'Network error.' }); }
};
