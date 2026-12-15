const { test, expect } = require('@playwright/test');

// test.sh starts the app with a 20 second idle timeout and a 10 second warning
const app = 'http://localhost:3000';
const apiKey = 'this_really_should_be_a_long_random_alphanumeric_value_but_this_still_works';
const applicationId = 'e9fdb985-9173-4e01-9d73-ac2d60d1dc8e';
const richardId = '00000000-0000-0000-0000-111111111111';

// each test waits out the idle timeout
test.describe.configure({ timeout: 90000 });

async function loginAsRichard(page) {
  await page.goto(app);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL(/localhost:9011/, { timeout: 15000 });
  await page.getByPlaceholder('Login').fill('richard@example.com');
  await page.getByPlaceholder('Password').fill('password');
  // on by default, but check anyway so every test has an SSO session for logout to end
  await page.getByLabel('Keep me signed in').check();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('richard@example.com')).toBeVisible({ timeout: 15000 });
}

test('warns before the idle timeout, and Stay logged in refreshes the session', async ({ page }) => {
  await loginAsRichard(page);
  const warning = page.getByRole('alertdialog', { name: 'Your session is about to expire' });
  await expect(warning).toBeVisible({ timeout: 20000 });

  const refresh = page.waitForResponse((response) => response.url().includes('/app/refresh/') && response.request().method() === 'POST');
  await warning.getByRole('button', { name: 'Stay logged in' }).click();
  expect((await refresh).status()).toBe(200);
  await expect(warning).toBeHidden();
  await expect(page.getByText('richard@example.com')).toBeVisible();
});

test('logs the user out of the app and FusionAuth when nobody responds', async ({ page }) => {
  await loginAsRichard(page);
  await expect(page.getByRole('alertdialog')).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible({ timeout: 30000 });

  // the SSO session ended too, so FusionAuth asks for the password again
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByPlaceholder('Password')).toBeVisible({ timeout: 15000 });
});

test('activity in one tab keeps the other tab logged in', async ({ page, context }) => {
  await loginAsRichard(page);
  const other = await context.newPage();
  await other.goto(app);
  await expect(other.getByText('richard@example.com')).toBeVisible({ timeout: 15000 });

  // keep the second tab active past the point where the first tab would warn
  for (let i = 0; i < 6; i++) {
    await other.keyboard.press('Shift');
    await other.waitForTimeout(2000);
  }
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.getByText('richard@example.com')).toBeVisible();
});

test('logs the user out of FusionAuth when an automatic refresh fails', async ({ page, request }) => {
  await loginAsRichard(page);

  // revoke only the application's refresh token, so the SSO session survives
  const revoke = await request.delete(`http://localhost:9011/api/jwt/refresh?applicationId=${applicationId}&userId=${richardId}`, {
    headers: { Authorization: apiKey },
  });
  expect(revoke.status()).toBe(200);

  // stay active until the SDK's next refresh fails, about 20 seconds after login
  const loginButton = page.getByRole('button', { name: 'Log in' });
  for (let i = 0; i < 20 && !(await loginButton.isVisible()); i++) {
    await page.keyboard.press('Shift').catch(() => {});
    await page.waitForTimeout(2000);
  }
  await expect(loginButton).toBeVisible();

  await loginButton.click();
  await expect(page.getByPlaceholder('Password')).toBeVisible({ timeout: 15000 });
});

test('a logout in one tab logs the other tab out cleanly', async ({ page, context }) => {
  await loginAsRichard(page);
  const other = await context.newPage();
  await other.goto(app);
  await other.getByRole('button', { name: 'Log out' }).click();
  await expect(other.getByRole('button', { name: 'Log in' })).toBeVisible({ timeout: 15000 });

  // stay active, so the first tab logs out because its refresh fails, not because of the idle timer
  const loginButton = page.getByRole('button', { name: 'Log in' });
  for (let i = 0; i < 25 && !(await loginButton.isVisible()); i++) {
    await page.keyboard.press('Shift').catch(() => {});
    await page.waitForTimeout(2000);
  }
  await expect(loginButton).toBeVisible();
  await expect(page).toHaveURL(/localhost:3000/);

  await loginButton.click();
  await expect(page.getByPlaceholder('Password')).toBeVisible({ timeout: 15000 });
});
