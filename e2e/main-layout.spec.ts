import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('user-storage', JSON.stringify({
      state: {
        user: { id: 'u1', username: '测试用户', role: 'ADMIN' },
        token: 'test-token',
        isAuthenticated: true,
        role: 'ADMIN',
      },
      version: 0,
    }));
  });
  await page.route('**/api/**', (route) => route.fulfill({
    json: { code: 0, message: '', factories: [] },
  }));
});

test('桌面内容滚动时侧栏、更新记录和顶栏保持可见', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/dashboard');
  const content = page.locator('.main-content');
  const sider = page.locator('.main-sider');
  const header = page.locator('.main-header');
  const entry = sider.getByRole('button', { name: '更新记录' });
  await expect(entry).toBeVisible();
  await content.evaluate((element) => {
    const spacer = document.createElement('div');
    spacer.style.height = '2000px';
    element.appendChild(spacer);
  });

  for (const toggle of ['收起侧栏', '展开侧栏']) {
    const before = await Promise.all([sider.boundingBox(), header.boundingBox(), entry.boundingBox()]);
    await content.hover();
    await page.mouse.wheel(0, 500);
    await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const after = await Promise.all([sider.boundingBox(), header.boundingBox(), entry.boundingBox()]);
    for (let i = 0; i < before.length; i++) {
      expect(after[i]?.y).toBeCloseTo(before[i]!.y, 0);
    }
    expect(after[0]?.height).toBe(720);
    expect(after[2]!.y + after[2]!.height).toBeLessThanOrEqual(720);
    await page.getByRole('button', { name: toggle }).click();
    await content.evaluate((element) => { element.scrollTop = 0; });
  }
});

test('桌面矮窗口保留底部入口且菜单仍可滚动', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 350 });
  await page.goto('/dashboard');
  const sider = page.locator('.main-sider');
  const menu = sider.locator('.main-menu');
  const entry = sider.getByRole('button', { name: '更新记录' });
  await expect(entry).toBeVisible();
  const box = await entry.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(350);
  await menu.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await menu.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
});

test('窄屏继续使用抽屉导航', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/dashboard');
  await expect(page.locator('.main-sider')).toHaveCount(0);
  await page.getByRole('button', { name: '打开菜单' }).click();
  const drawer = page.locator('.nav-drawer');
  await expect(drawer.getByRole('menuitem', { name: '厂区', exact: true })).toBeVisible();
  await drawer.getByRole('menuitem', { name: '厂区', exact: true }).click();
  await expect(page).toHaveURL(/\/factory$/);
  await expect(drawer).not.toBeVisible();
});
