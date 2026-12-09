const { test, expect } = require('@playwright/test');

const app = 'http://localhost:3000';
const stage = process.env.QUICKSTART_STAGE;

function trackPageDiagnostics(page) {
  const consoleMessages = [];
  const pageErrors = [];

  page.on('console', msg => {
    consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
  });

  page.on('pageerror', err => {
    pageErrors.push(err.message);
  });

  return async () => {
    console.log('\n=== DEBUG INFO ===');
    console.log('Page URL:', page.url());
    try {
      console.log('Page HTML:', await page.content());
    } catch (contentError) {
      console.log('Page HTML: <unavailable, page/context already closed>', contentError.message);
    }
    console.log('\nConsole messages:', consoleMessages);
    console.log('\nPage errors:', pageErrors);
    console.log('=== END DEBUG ===\n');
  };
}

function withDiagnostics(body) {
  return async ({ page }) => {
    const dumpDiagnostics = trackPageDiagnostics(page);
    try {
      await body(page);
    } catch (error) {
      await dumpDiagnostics();
      throw error;
    }
  };
}

async function startLogin(page) {
  await page.goto(app);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.waitForURL(/localhost:9011/, { timeout: 15000 });
}

async function loginAsRichard(page) {
  await startLogin(page);
  await page.getByPlaceholder('Login').fill('richard@example.com');
  await page.getByPlaceholder('Password').fill('password');
  await page.getByRole('button', { name: 'Submit' }).click();
  await page.waitForURL(`${app}/account`, { timeout: 15000 });
  await expect(page.getByText('richard@example.com')).toBeVisible();
}

async function logout(page) {
  await page.getByRole('button', { name: 'Logout' }).click();
  await page.waitForURL(`${app}/`, { timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
}

test('FusionAuth admin login', withDiagnostics(async page => {
  test.skip(stage !== '1-customized');
  await page.goto('http://localhost:9011/admin/');
  await page.waitForLoadState('networkidle');

  await page.getByPlaceholder('Login').fill('admin@example.com');
  await page.getByPlaceholder('Password').fill('password');
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page).toHaveURL(/\/admin\//);
  await expect(page.getByRole('heading', { name: 'Recent logins' })).toBeVisible();
}));

test('customized app moves between the home and account pages', withDiagnostics(async page => {
  test.skip(stage !== '1-customized');
  await page.goto(app);
  await expect(page.getByText('Log in to request your information')).toBeVisible();
  await page.getByRole('button', { name: 'Login' }).click();
  await page.waitForURL(`${app}/account`);
  await expect(page.getByText('Your note will display here')).toBeVisible();
  await logout(page);
}));

test('account page sends logged-out users home', withDiagnostics(async page => {
  test.skip(stage === '1-customized');
  await page.goto(`${app}/account`);
  await page.waitForURL(`${app}/`, { timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
}));

test('login and logout via FusionAuth', withDiagnostics(async page => {
  test.skip(stage !== '2-fusionauth-added');
  await loginAsRichard(page);
  await expect(page.getByText('Your note will display here')).toBeVisible();
  await logout(page);
}));

test('each user gets their own note', withDiagnostics(async page => {
  test.skip(stage !== '3-user-notes');
  test.setTimeout(60000);
  await loginAsRichard(page);
  await expect(page.getByRole('heading', { name: 'Your note' })).toBeVisible();
  await expect(page.locator('textarea')).toHaveValue('Hello Richard! This note is yours alone.');
  await page.locator('textarea').fill('Pied Piper ideas');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Saved')).toBeVisible();
  await page.reload();
  await expect(page.locator('textarea')).toHaveValue('Pied Piper ideas');
  await logout(page);

  await startLogin(page);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByPlaceholder('Email').fill('monica@example.com');
  await page.getByPlaceholder('Password').fill('password');
  await page.getByRole('button', { name: 'Register' }).click();
  await page.waitForURL(`${app}/account`, { timeout: 15000 });
  await expect(page.locator('textarea')).toHaveValue('Hello monica@example.com! This note is yours alone.');
  await logout(page);

  await loginAsRichard(page);
  await expect(page.locator('textarea')).toHaveValue('Pied Piper ideas');
}));
