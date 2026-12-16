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

// When HUBSPOT_PORTAL_ID is set, refuses to continue unless the access token
// belongs to that portal. Unset means no check, so existing setups keep working.
export async function verifyPortal(env, envName) {
  const expected = env.HUBSPOT_PORTAL_ID?.trim();
  if (!expected) return;

  const where = envName === 'default' ? '' : ` (env: ${envName})`;

  if (!/^\d+$/.test(expected)) {
    console.error(`Error: HUBSPOT_PORTAL_ID must be a numeric portal ID, got "${expected}"${where}.`);
    process.exit(1);
  }
  if (!env.HUBSPOT_ACCESS_TOKEN) {
    console.error(`Error: HUBSPOT_PORTAL_ID is set but HUBSPOT_ACCESS_TOKEN is not${where}.`);
    process.exit(1);
  }

  let actual;
  try {
    actual = await fetchTokenPortal(env);
  } catch (err) {
    console.error(`Error: HUBSPOT_PORTAL_ID check failed${where}: ${err.message}`);
    console.error('Unset HUBSPOT_PORTAL_ID to skip this check.');
    process.exit(1);
  }

  if (actual.portalId !== expected) {
    const details = [actual.accountType, actual.uiDomain].filter(Boolean).join(', ');
    console.error(`Error: portal mismatch${where}.`);
    console.error(`  HUBSPOT_PORTAL_ID expects portal ${expected}`);
    console.error(`  HUBSPOT_ACCESS_TOKEN belongs to portal ${actual.portalId}${details ? ` (${details})` : ''}`);
    console.error('Fix the token or the portal ID in your .env file before running anything against this portal.');
    process.exit(1);
  }
}
