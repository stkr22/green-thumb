import { expect, stamp, test } from './fixtures';

// Headless Chromium has no push service and the Vite dev server registers no
// service worker, so stand in for both: a fake PushManager that remembers its
// subscription across reloads (like a real one) and reports the VAPID key it
// was created with. Everything above it — permission, server registration,
// reconciliation on load, unsubscribe — is the real app against the real API.
async function fakePushService(page: import('@playwright/test').Page) {
  await page.context().grantPermissions(['notifications']);
  await page.addInitScript(() => {
    const STORE = 'fake-push-subscription';
    const asSubscription = (stored: { endpoint: string; key: number[] }) => ({
      endpoint: stored.endpoint,
      options: { applicationServerKey: new Uint8Array(stored.key).buffer },
      toJSON: () => ({ endpoint: stored.endpoint, keys: { p256dh: 'fake-p256dh', auth: 'fake-auth' } }),
      unsubscribe: async () => {
        localStorage.removeItem(STORE);
        return true;
      },
    });
    const pushManager = {
      getSubscription: async () => {
        const raw = localStorage.getItem(STORE);
        return raw ? asSubscription(JSON.parse(raw)) : null;
      },
      subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => {
        const stored = { endpoint: `https://push.example/${Date.now()}`, key: [...applicationServerKey] };
        localStorage.setItem(STORE, JSON.stringify(stored));
        return asSubscription(stored);
      },
    };
    Object.defineProperty(navigator.serviceWorker, 'ready', { value: Promise.resolve({ pushManager }) });
  });
}

test('push notifications can be enabled, survive a reload, and be disabled', async ({ page }) => {
  await fakePushService(page);
  await page.goto('/profile');

  await page.getByRole('button', { name: 'Enable on this device' }).click();
  await expect(page.getByText('Push notifications enabled on this device')).toBeVisible();

  // On load the subscription is checked against the server's key and re-registered.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Disable on this device' })).toBeVisible();

  await page.getByRole('button', { name: 'Disable on this device' }).click();
  await expect(page.getByRole('button', { name: 'Enable on this device' })).toBeVisible();
});

test('the ntfy topic override is saved and shown after a reload', async ({ page }) => {
  await page.goto('/profile');
  await page.getByLabel('ntfy topic override').fill('my-e2e-topic');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Notification settings saved')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('ntfy topic override')).toHaveValue('my-e2e-topic');
  await page.getByLabel('ntfy topic override').fill('');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
});

test('a revoked device is signed out while this one stays signed in', async ({ page, browser }) => {
  // Its own user agent, so the list can tell it from this browser.
  const other = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
  });
  await other.request.get('/auth/dev-login');
  expect((await other.request.get('/auth/me')).status()).toBe(200);

  await page.goto('/profile');
  const devices = page.getByRole('list', { name: 'Signed-in devices' });
  await expect(devices.getByText('This device')).toBeVisible();
  await devices.getByRole('button', { name: 'Revoke Firefox on Linux' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke', exact: true }).click();
  await expect(page.getByText('Firefox on Linux revoked')).toBeVisible();
  await expect(devices.getByRole('button', { name: 'Revoke Firefox on Linux' })).toHaveCount(0);

  expect((await other.request.get('/auth/me')).status()).toBe(401);
  expect((await page.request.get('/auth/me')).status()).toBe(200);
  await other.close();
});

test('an API token can be created, used and revoked', async ({ page, playwright, baseURL }) => {
  const name = `script-${stamp()}`;
  await page.goto('/profile');
  await page.getByLabel('Token name').fill(name);
  await page.getByRole('button', { name: 'Generate token' }).click();
  const token = await page.getByLabel('New API token').inputValue();

  const script = await playwright.request.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  expect((await script.get('/api/v1/plants')).status()).toBe(200);

  await page.getByRole('button', { name: `Revoke ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke', exact: true }).click();
  await expect(page.getByText(`${name} revoked`)).toBeVisible();
  expect((await script.get('/api/v1/plants')).status()).toBe(401);
  await script.dispose();
});
