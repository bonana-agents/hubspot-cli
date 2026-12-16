import readline from 'readline';

const ACCOUNT_DETAILS_URL = 'https://api.hubapi.com/account-info/v3/details';

// Looks up which portal the access token belongs to. The token alone decides
// which portal every command talks to, so this is the only reliable source.
export async function fetchTokenPortal(env) {
  const res = await fetch(ACCOUNT_DETAILS_URL, {
    headers: { Authorization: `Bearer ${env.HUBSPOT_ACCESS_TOKEN}` },
  });
  if (!res.ok) {
    throw new Error(`could not look up the token's portal (${ACCOUNT_DETAILS_URL}): HTTP ${res.status}`);
  }
  const body = await res.json();
  return { portalId: String(body.portalId), accountType: body.accountType, uiDomain: body.uiDomain };
}

function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(/^y(es)?$/i.test(answer.trim()));
    });
  });
}

// When HUBSPOT_PORTAL_ID is set, warns if the access token belongs to another
// portal. With ignoreMismatch (--ignore-portal-mismatch) it continues after the
// warning; otherwise it asks in a terminal, and stops when there is no terminal
// to ask in (CI, an agent's shell). Unset means no check at all.
export async function verifyPortal(env, envName, { ignoreMismatch = false } = {}) {
  const expected = env.HUBSPOT_PORTAL_ID?.trim();
  if (!expected) return;

  const where = envName === 'default' ? '' : ` (env: ${envName})`;

  if (!/^\d+$/.test(expected)) {
    console.warn(`Warning: HUBSPOT_PORTAL_ID should be a numeric portal ID, got "${expected}"${where}. Portal check skipped.`);
    return;
  }
  if (!env.HUBSPOT_ACCESS_TOKEN) {
    console.warn(`Warning: HUBSPOT_PORTAL_ID is set but HUBSPOT_ACCESS_TOKEN is not${where}. Portal check skipped.`);
    return;
  }

  let actual;
  try {
    actual = await fetchTokenPortal(env);
  } catch (err) {
    console.warn(`Warning: portal check skipped${where}: ${err.message}`);
    return;
  }

  if (actual.portalId === expected) return;

  const details = [actual.accountType, actual.uiDomain].filter(Boolean).join(', ');
  console.warn(`Warning: portal mismatch${where}.`);
  console.warn(`  HUBSPOT_PORTAL_ID expects portal ${expected}`);
  console.warn(`  HUBSPOT_ACCESS_TOKEN belongs to portal ${actual.portalId}${details ? ` (${details})` : ''}`);

  if (ignoreMismatch) {
    console.warn('Continuing anyway (--ignore-portal-mismatch).');
    return;
  }

  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    console.error('Stopped: no terminal to confirm in. Rerun with --ignore-portal-mismatch to continue against this portal.');
    process.exit(1);
  }

  if (!(await confirm(`Continue against portal ${actual.portalId}? [y/N] `))) {
    console.error('Aborted.');
    process.exit(1);
  }
}
