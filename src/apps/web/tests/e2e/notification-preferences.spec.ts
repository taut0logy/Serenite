import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { noHorizontalScroll } from './support/assessment';
import { registerAndSignIn, signIn, signOut } from './support/flows';
import { bearer } from './support/groups';
import { responder } from './support/support';

test.describe.configure({ timeout: 240_000 });

const PATH = '/account/notifications';
const SAVED = { hasText: 'Your settings are saved.' };

// Browsers cannot reach a real push service in e2e, so subscribe is stubbed (R17).
function stubPush() {
  const bytes = (n: number) => btoa(String.fromCharCode(...Array<number>(n).fill(7)));
  const slot = 'e2e.push.endpoint';
  const subscription = () => {
    const endpoint = sessionStorage.getItem(slot);
    return endpoint
      ? {
          endpoint,
          toJSON: () => ({ endpoint, keys: { p256dh: bytes(65), auth: bytes(16) } }),
          unsubscribe: () => {
            sessionStorage.removeItem(slot);
            return Promise.resolve(true);
          },
        }
      : null;
  };
  PushManager.prototype.subscribe = () => {
    sessionStorage.setItem(slot, `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`);
    return Promise.resolve(subscription() as unknown as PushSubscription);
  };
  PushManager.prototype.getSubscription = () =>
    Promise.resolve(subscription() as unknown as PushSubscription | null);
}

const group = (page: Page, name: string) => page.getByRole('group', { name });
const devices = async (page: Page) => {
  const res = await page.request.get('/v1/notifications/devices', {
    headers: { authorization: `Bearer ${await bearer(page)}` },
  });
  return ((await res.json()) as { items: unknown[] }).items;
};
const preferences = async (page: Page) => {
  const res = await page.request.get('/v1/notifications/preferences', {
    headers: { authorization: `Bearer ${await bearer(page)}` },
  });
  return (await res.json()) as {
    categories: Record<string, { email: boolean; push: boolean }>;
    timeZone: string;
    locale: string;
  };
};

async function openSettings(page: Page) {
  await page.goto(PATH);
  await expect(page.getByRole('heading', { name: 'Notification settings' })).toBeVisible();
  await expect(group(page, 'Group sessions')).toBeVisible();
}

test.describe('notification preferences', () => {
  test.describe.configure({ mode: 'serial' });
  let context: BrowserContext;
  let page: Page;
  let email: string;

  test.beforeAll(async ({ browser, baseURL }) => {
    context = await browser.newContext({ ...(baseURL && { baseURL }) });
    await context.grantPermissions(['notifications']);
    await context.addInitScript(stubPush);
    page = await context.newPage();
    email = await registerAndSignIn(page, 'np', PATH);
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test('N9 save preferences; a second tab saving first gives a conflict that keeps my changes', async () => {
    await openSettings(page);
    const second = await context.newPage();
    await openSettings(second);

    await group(page, 'Support conversations').getByRole('checkbox', { name: 'Email' }).check();
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter(SAVED)).toBeVisible();
    const saved = await preferences(page);
    expect(saved.categories['support']?.email).toBe(true);
    expect(saved.timeZone).not.toBe('');
    expect(saved.locale).toBe('en');

    await group(second, 'Group suggestions').getByRole('checkbox', { name: 'Push' }).check();
    await second.getByRole('button', { name: 'Save settings' }).click();
    await expect(second.getByRole('status').filter(SAVED)).toBeVisible();

    await group(page, 'Check-ins').getByRole('checkbox', { name: 'Email' }).uncheck();
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'We kept your changes' })).toBeVisible();
    await expect(
      group(page, 'Check-ins').getByRole('checkbox', { name: 'Email' }),
    ).not.toBeChecked();

    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter(SAVED)).toBeVisible();
    const final = await preferences(page);
    expect(final.categories['checkins']?.email).toBe(false);
    expect(final.categories['suggestions']?.push).toBe(true);
    await second.close();
  });

  test('N9 responder sees the staff row with email locked; a member does not', async ({
    browser,
    baseURL,
  }) => {
    await openSettings(page);
    await expect(group(page, 'Support team alerts')).toHaveCount(0);

    const staff = await responder(browser, baseURL, 'Rhea');
    try {
      await openSettings(staff.page);
      const row = group(staff.page, 'Support team alerts');
      await expect(row.getByRole('checkbox', { name: 'Email' })).toBeChecked();
      await expect(row.getByRole('checkbox', { name: 'Email' })).toBeDisabled();
      await expect(row.getByRole('checkbox', { name: 'Push' })).toBeEnabled();
    } finally {
      await staff.context.close();
    }
  });

  test('N10 enable push registers a device; disable removes it', async () => {
    await openSettings(page);
    await page.getByRole('button', { name: 'Turn on push' }).click();
    await expect(page.getByText('Push is on for this device.')).toBeVisible();
    expect(await devices(page)).toHaveLength(1);

    await page.reload();
    await expect(page.getByText('Push is on for this device.')).toBeVisible();

    await page.getByRole('button', { name: 'Turn off push' }).click();
    await expect(page.getByRole('button', { name: 'Turn on push' })).toBeVisible();
    expect(await devices(page)).toHaveLength(0);
  });

  test('N10 denied permission shows the help and registers nothing', async () => {
    const blocked = await context.newPage();
    await blocked.addInitScript(() => {
      Notification.requestPermission = () => Promise.resolve('denied');
    });
    await openSettings(blocked);
    await blocked.getByRole('button', { name: 'Turn on push' }).click();
    await expect(blocked.getByText(/Notifications are blocked for this site/)).toBeVisible();
    expect(await devices(blocked)).toHaveLength(0);
    await blocked.close();
  });

  test('N13 Bangla without horizontal scroll at 360 and 320', async () => {
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(`/bn${PATH}`);
      await expect(page.getByRole('heading', { name: 'বিজ্ঞপ্তির সেটিংস' })).toBeVisible();
      await expect(page.getByRole('group', { name: 'গ্রুপ সেশন' })).toBeVisible();
      await noHorizontalScroll(page);
    }
  });

  test('N12 sign-out deletes the device: none is left after signing back in', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page);
    await page.getByRole('button', { name: 'Turn on push' }).click();
    await expect(page.getByText('Push is on for this device.')).toBeVisible();
    expect(await devices(page)).toHaveLength(1);

    await signOut(page);
    await signIn(page, email, PATH);
    await page.waitForURL((url) => url.pathname === PATH);
    expect(await devices(page)).toHaveLength(0);
    await expect(page.getByRole('button', { name: 'Turn on push' })).toBeVisible();
  });
});

test('N13 signed out: the settings page does the A1 detour', async ({ page }) => {
  await page.goto(PATH);
  await expect(page).toHaveURL(/sign-in.next=%2Faccount%2Fnotifications/);
});
