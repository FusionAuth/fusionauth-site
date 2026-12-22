const { test, expect } = require('@playwright/test');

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

test('FusionAuth admin login', async ({ page }) => {
  const dumpDiagnostics = trackPageDiagnostics(page);

  try {
    await page.goto('http://localhost:9011/admin/');
    await page.waitForLoadState('networkidle');

    await page.getByPlaceholder('Login').fill('admin@example.com');
    await page.getByPlaceholder('Password').fill('password');
    await page.getByRole('button', { name: 'Submit' }).click();

    await expect(page).toHaveURL(/\/admin\//);
    await expect(page.getByRole('button', { name: 'admin@example.com' })).toBeVisible();
  }
  catch (error) {
    await dumpDiagnostics();
    throw error;
  }
});

test('WordPress OIDC login via FusionAuth', async ({ page }) => {
  const dumpDiagnostics = trackPageDiagnostics(page);

  try {
    await page.goto('http://localhost:3000');

    await expect(page.getByRole('heading', { name: /^Welcome$/i })).toBeVisible();

    await page.getByRole('link', { name: /Login/i }).first().click();

    await page.waitForURL(/localhost:3000\/wp-login\.php/);
    await page.getByRole('link', { name: /Login with OpenID Connect/i }).click();

    await page.waitForURL(/localhost:9011/);

    await page.getByPlaceholder('Login').fill('richard@example.com');
    await page.getByPlaceholder('Password').fill('password');
    await page.getByRole('button', { name: 'Submit' }).click();

    await page.waitForURL(/localhost:3000\/account/);

    await expect(page.getByText('richard@example.com', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Logout/i })).toBeVisible();

    await page.getByRole('link', { name: /Logout/i }).click();

    // Logout must complete in a single click, not land on WordPress's
    // "Do you really want to log out?" confirmation page.
    await page.waitForURL(/localhost:3000\/wp-login\.php/);
    await expect(page.getByText(/you are now logged out/i)).toBeVisible();

    await page.goto('http://localhost:3000');
    await expect(page.getByRole('link', { name: /Login/i })).toBeVisible();
  } catch (error) {
    await dumpDiagnostics();
    throw error;
  }
});

test('Unauthenticated access to /account redirects to login', async ({ page }) => {
  const dumpDiagnostics = trackPageDiagnostics(page);

  try {
    await page.goto('http://localhost:3000/account');

    await page.waitForURL(/localhost:3000\/wp-login\.php/);
    await page.getByRole('link', { name: /Login with OpenID Connect/i }).click();

    await page.waitForURL(/localhost:9011/);

    await expect(page.getByPlaceholder('Login')).toBeVisible();
    await expect(page.getByPlaceholder('Password')).toBeVisible();
  } catch (error) {
    await dumpDiagnostics();
    throw error;
  }
});

test('Admin bar is hidden for non-admin users', async ({ page }) => {
  const dumpDiagnostics = trackPageDiagnostics(page);

  try {
    await page.goto('http://localhost:3000');
    await page.getByRole('link', { name: /Login/i }).first().click();

    await page.waitForURL(/localhost:3000\/wp-login\.php/);
    await page.getByRole('link', { name: /Login with OpenID Connect/i }).click();

    await page.waitForURL(/localhost:9011/);
    await page.getByPlaceholder('Login').fill('richard@example.com');
    await page.getByPlaceholder('Password').fill('password');
    await page.getByRole('button', { name: 'Submit' }).click();

    await page.waitForURL(/localhost:3000\/account/);

    const adminBar = page.locator('#wpadminbar');
    await expect(adminBar).not.toBeVisible();
  } catch (error) {
    await dumpDiagnostics();
    throw error;
  }
});

test('After login, user is redirected to /account', async ({ page }) => {
  const dumpDiagnostics = trackPageDiagnostics(page);

  try {
    await page.goto('http://localhost:3000/account');

    await page.waitForURL(/localhost:3000\/wp-login\.php/);
    await page.getByRole('link', { name: /Login with OpenID Connect/i }).click();

    await page.waitForURL(/localhost:9011/);

    await page.getByPlaceholder('Login').fill('richard@example.com');
    await page.getByPlaceholder('Password').fill('password');
    await page.getByRole('button', { name: 'Submit' }).click();

    await page.waitForURL(/localhost:3000\/account/);

    await expect(page.getByText('richard@example.com', { exact: true })).toBeVisible();
    await expect(page.getByText('Name:', { exact: true })).toBeVisible();
    await expect(page.getByText(/Richard Hendricks/)).toBeVisible();
  } catch (error) {
    await dumpDiagnostics();
    throw error;
  }
});
