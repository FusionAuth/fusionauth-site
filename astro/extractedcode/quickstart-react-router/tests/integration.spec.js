const { test, expect } = require('@playwright/test');

const app = 'http://localhost:3000';
const fusionAuth = 'http://localhost:9011';
const apiKey = 'this_really_should_be_a_long_random_alphanumeric_value_but_this_still_works';
const applicationId = 'f0510a74-da7a-4101-a474-05e7f1d5ba7e';
const stage = process.env.QUICKSTART_STAGE;

test.use({ actionTimeout: 10000 });

function noteField(page) {
  return page.getByRole('textbox', { name: 'Your note' });
}

async function saveNote(page, text) {
  await noteField(page).fill(text);
  const saved = page.waitForResponse(response => response.request().method() === 'POST' && response.ok());
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await saved;
  await page.reload();
  await expect(noteField(page)).toHaveValue(text);
}

async function startLogin(page) {
  await page.goto(app);
  await expect(page).toHaveURL(/localhost:3000\/login/);
  await expect(noteField(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Log in with FusionAuth' }).click();
  await expect(page).toHaveURL(/localhost:9011\/oauth2\/authorize/);
  expect(new URL(page.url()).searchParams.get('code_challenge_method')).toBe('S256');
}

async function logIn(page, email) {
  await startLogin(page);
  await page.getByPlaceholder('Login').fill(email);
  await page.getByPlaceholder('Password').fill('password');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page).toHaveURL(url => url.origin === app && url.pathname === '/');
}

test('starter app saves a note', async ({ page }) => {
  test.skip(stage !== '0-start');
  await page.goto(app);
  await saveNote(page, 'Starter note');
});

test('FusionAuth login, note edit, and logout', async ({ page, request }) => {
  test.skip(stage !== '1-fusionauth-added');
  const anonymous = await request.post(app + '/?index', { form: { content: 'Anonymous write' }, maxRedirects: 0 });
  expect(anonymous.status()).toBe(302);
  expect(anonymous.headers()['location']).toBe('/login');

  await logIn(page, 'richard@example.com');
  await expect(noteField(page)).toHaveValue('Starter note');
  await saveNote(page, 'Shared note');
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(url => url.origin === app && url.pathname === '/login');
  await page.goto(app);
  await expect(page).toHaveURL(/localhost:3000\/login/);
  await startLogin(page);
  await expect(page.getByPlaceholder('Login')).toBeVisible();
});

test('each user gets their own note', async ({ page, browser, request }) => {
  test.skip(stage !== '2-multi-user');
  test.setTimeout(60000);
  const headers = { Authorization: apiKey };
  const created = await request.post(`${fusionAuth}/api/user/registration`, {
    headers,
    data: {
      user: { email: 'monica@example.com', password: 'password', firstName: 'Monica', lastName: 'Hall' },
      registration: { applicationId },
      skipVerification: true,
    },
  });
  expect(created.ok()).toBeTruthy();
  const monicaId = (await created.json()).user.id;

  try {
    await logIn(page, 'richard@example.com');
    await expect(page.getByRole('heading', { name: 'Welcome, Richard Hendricks' })).toBeVisible();
    await expect(noteField(page)).toHaveValue('Write a note, Richard Hendricks.');
    await saveNote(page, 'Richard’s private note');

    const otherPage = await browser.newPage();
    await logIn(otherPage, 'monica@example.com');
    await expect(otherPage.getByRole('heading', { name: 'Welcome, Monica Hall' })).toBeVisible();
    await expect(noteField(otherPage)).toHaveValue('Write a note, Monica Hall.');
    await saveNote(otherPage, 'Monica’s private note');

    await page.reload();
    await expect(noteField(page)).toHaveValue('Richard’s private note');
  } finally {
    await request.delete(`${fusionAuth}/api/user/${monicaId}?hardDelete=true`, { headers });
  }
});
