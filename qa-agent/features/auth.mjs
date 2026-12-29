import { ok, eq } from '../lib/run.mjs';
import { Api, uid } from '../lib/api.mjs';
import { OWNER, uiLogin, dismissGuide, monitor } from '../lib/ui.mjs';
import { VIEWPORTS } from '../lib/browser.mjs';

export const meta = {
  name: 'Authentication & access control',
  purpose: 'Sign up, sign in, sign out, session, route protection',
  entry: '/login, /signup',
};

export async function run(ctx) {
  const { run, stack } = ctx;
  const F = meta.name;
  const newCtx = (vp = 'laptop') => ctx.browser.newContext({ viewport: VIEWPORTS[vp] });

  await run.tc(F, 'Sign in through the real UI lands on the dashboard', async (t) => {
    const c = await newCtx();
    t.close = () => c.close();
    const page = await c.newPage();
    t.page = page;
    monitor(page, t);
    await uiLogin(page, stack.webUrl, OWNER.email, OWNER.password);
    await page.waitForURL(/\/dashboard/, { timeout: 10000 });
    await page.locator('h1').first().waitFor({ timeout: 10000 });
    ok(await page.locator('h1').first().isVisible(), 'dashboard heading not visible');
  });

  await run.tc(F, 'Wrong password shows an error and stays on /login', async (t) => {
    const c = await newCtx();
    t.close = () => c.close();
    const page = await c.newPage();
    t.page = page;
    await uiLogin(page, stack.webUrl, OWNER.email, 'Wrong-Password-999');
    await page.waitForTimeout(1200);
    ok(/\/login/.test(page.url()), `left /login (${page.url()})`);
    const text = (await page.locator('body').innerText()).toLowerCase();
    ok(
      /invalid|incorrect|wrong|not match|try again/.test(text),
      'no visible error message after a failed sign in',
    );
  });

  await run.tc(F, 'Empty sign-in form is blocked with feedback', async (t) => {
    const c = await newCtx();
    t.close = () => c.close();
    const page = await c.newPage();
    t.page = page;
    await page.goto(stack.webUrl + '/login');
    await page.locator('input[type=password]').waitFor();
    await page.click('button[type=submit]');
    await page.waitForTimeout(600);
    ok(/\/login/.test(page.url()), 'navigated away with empty form');
    const text = (await page.locator('body').innerText()).toLowerCase();
    ok(/required|enter|valid|email/.test(text), 'no validation message for empty form');
  });

  await run.tc(
    F,
    'Unknown email and wrong password give the same message (no account enumeration)',
    async () => {
      const api = new Api(stack.apiUrl);
      const a = await api.post('/auth/login', { email: OWNER.email, password: 'nope-nope-nope-1' });
      const b = await api.post('/auth/login', {
        email: `nobody-${uid()}@qa.test`,
        password: 'nope-nope-nope-1',
      });
      eq([a.status, b.status], [401, 401], 'statuses');
      eq(
        a.body?.error?.message,
        b.body?.error?.message,
        'error messages differ between known and unknown email',
      );
    },
  );

  await run.tc(F, 'Signed-out visit to a protected page redirects to /login', async (t) => {
    const c = await newCtx();
    t.close = () => c.close();
    const page = await c.newPage();
    t.page = page;
    await page.goto(stack.webUrl + '/inventory');
    await page.waitForURL(/\/login/, { timeout: 8000 });
  });

  await run.tc(
    F,
    'Signing out ends the session (back button / reload cannot re-enter)',
    async (t) => {
      const c = await newCtx();
      t.close = () => c.close();
      const page = await c.newPage();
      t.page = page;
      await uiLogin(page, stack.webUrl, OWNER.email, OWNER.password);
      await page.waitForURL(/dashboard/);
      await dismissGuide(page);
      await page.getByText('QO', { exact: true }).first().click(); // avatar menu
      await page.getByRole('menuitem', { name: /sign out|log out/i }).click();
      await page.waitForURL(/\/login/, { timeout: 8000 });
      await page.goto(stack.webUrl + '/dashboard');
      await page.waitForURL(/\/login/, { timeout: 8000 });
    },
  );

  await run.tc(F, 'API rejects missing, garbage and tampered tokens (401)', async () => {
    const api = new Api(stack.apiUrl);
    eq((await api.get('/products')).status, 401, 'no token');
    api.token = 'garbage';
    eq((await api.get('/products')).status, 401, 'garbage token');
    api.token = ctx.api.token.slice(0, -4) + 'AAAA';
    eq((await api.get('/products')).status, 401, 'tampered signature');
  });

  await run.tc(F, 'Every API data route refuses unauthenticated requests', async () => {
    const api = new Api(stack.apiUrl);
    const paths = [
      '/products',
      '/categories',
      '/suppliers',
      '/customers',
      '/orders',
      '/purchase-orders',
      '/stock-adjustments',
      '/stock-movements',
      '/udhaar/customers',
      '/sales/products',
      '/settings',
      '/users',
      '/analytics/overview',
      '/reports',
      '/search?q=a',
      '/notifications',
      '/setup-guide',
      '/auth/me',
    ];
    const open = [];
    for (const p of paths) {
      const r = await api.get(p);
      if (r.status !== 401) open.push(`${p}→${r.status}`);
    }
    ok(open.length === 0, `routes answering without sign-in: ${open.join(', ')}`);
  });

  await run.tc(
    F,
    'Sign-up creates an ADMIN of a brand-new shop with its own empty data',
    async () => {
      const api = new Api(stack.apiUrl);
      const e = `fresh-${uid()}@qa.test`;
      const me = await api.signup({
        name: 'Fresh Owner',
        email: e,
        password: 'Fresh-Owner-Pass-1',
        companyName: 'Fresh Shop',
      });
      eq(me.user.role, 'ADMIN', 'role');
      eq((await api.get('/products')).body.data.length, 0, 'new shop should have no products');
      eq((await api.get('/customers')).body.data.length, 0, 'new shop should have no customers');
    },
  );

  await run.tc(
    F,
    'Sign-up rejects duplicate email, weak password, bad email, missing name',
    async () => {
      const api = new Api(stack.apiUrl);
      const dup = await api.post('/auth/signup', {
        name: 'Dup',
        email: OWNER.email,
        password: 'Another-Pass-123',
      });
      ok([409, 400].includes(dup.status), `duplicate email accepted? status ${dup.status}`);
      const weak = await api.post('/auth/signup', {
        name: 'Weak',
        email: `w-${uid()}@qa.test`,
        password: '123',
      });
      eq(weak.status, 400, 'weak password');
      const bad = await api.post('/auth/signup', {
        name: 'Bad',
        email: 'not-an-email',
        password: 'Another-Pass-123',
      });
      eq(bad.status, 400, 'invalid email');
      const noname = await api.post('/auth/signup', {
        email: `n-${uid()}@qa.test`,
        password: 'Another-Pass-123',
      });
      eq(noname.status, 400, 'missing name');
    },
  );

  await run.tc(F, 'Sign-up page UI loads with its form on laptop and phone', async (t) => {
    for (const vp of ['laptop', 'phone']) {
      const c = await newCtx(vp);
      const page = await c.newPage();
      t.page = page;
      monitor(page, t);
      await page.goto(stack.webUrl + '/signup');
      await page.locator('input').first().waitFor({ timeout: 8000 });
      ok((await page.locator('input').count()) >= 2, `${vp}: sign-up fields missing`);
      await c.close();
    }
  });

  await run.tc(F, 'Password is never returned by any account endpoint', async () => {
    const me = await ctx.api.get('/auth/me');
    ok(!/password/i.test(me.text), '/auth/me leaks a password-related field');
    const users = await ctx.api.get('/users');
    ok(!/passwordHash|password_hash/i.test(users.text), '/users leaks a password hash');
  });

  await run.tc(F, 'Forgot-password does not reveal whether an email exists', async () => {
    const api = new Api(stack.apiUrl);
    const a = await api.post('/auth/forgot-password', { email: OWNER.email });
    const b = await api.post('/auth/forgot-password', { email: `ghost-${uid()}@qa.test` });
    eq(a.status, b.status, 'status differs between known and unknown email');
  });

  await run.tc(F, 'Change-password rejects the wrong current password', async () => {
    const r = await ctx.api.post('/auth/change-password', {
      currentPassword: 'definitely-wrong-1',
      newPassword: 'Brand-New-Pass-123',
      confirmPassword: 'Brand-New-Pass-123',
    });
    ok([400, 401, 403].includes(r.status), `accepted wrong current password: ${r.status}`);
  });
}
