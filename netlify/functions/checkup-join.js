// Adds a person to the Lead the Room Check-up SendFox list. Only the email address is sent.
// Netlify environment variable: SENDFOX_API_KEY (already set on this site for the mini course: the newer SendFox account).
const LIST_ID = 696925; // SendFox list "LTR Check-up" (the newer SendFox account). Fixed here so the page can't add people to other lists.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

exports.handler = async event => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed.' });
  let body;
  try { body = JSON.parse(event.body) || {}; } catch { return reply(400, { error: 'Invalid request.' }); }
  const email = String(body.email || '').trim().slice(0, 200);
  if (!EMAIL.test(email)) return reply(400, { error: 'Please enter a valid email address.' });
  if (body.consent !== true) return reply(400, { error: 'Please tick the box to agree to emails.' });
  const key = process.env.SENDFOX_API_KEY;
  if (!key || !LIST_ID) return reply(500, { error: 'Sign-up is not set up yet. Please try again later.' });
  try {
    const res = await fetch('https://api.sendfox.com/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ email, lists: [LIST_ID] })
    });
    // 422 is treated as "already on the list". This is an assumption, not confirmed in SendFox's docs.
    if (res.ok || res.status === 422) return reply(200, { success: true });
    console.error('SendFox refused the sign-up (' + res.status + '): ' + (await res.text()).slice(0, 300));
    return reply(502, { error: 'Sign-up failed. Please try again.' });
  } catch { return reply(502, { error: 'Network error. Please try again.' }); }
};
