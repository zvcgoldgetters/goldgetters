import { expect, type Locator, type Page } from '@playwright/test';

export class HomePage {
  readonly page: Page;
  readonly mainHeading: Locator;
  readonly contactNavLink: Locator;
  readonly navMenuToggle: Locator;
  readonly heroPrimaryCtaLink: Locator;
  readonly heroContactCtaLink: Locator;
  readonly logoLink: Locator;
  readonly themeToggle: Locator;

  constructor(page: Page) {
    this.page = page;
    this.mainHeading = page.getByRole('heading', {
      name: /zvc goldgetters/i,
      level: 1,
    });
    const header = page.locator('header');
    this.contactNavLink = header.getByRole('link', { name: /^contact$/i });
    this.navMenuToggle = page.getByRole('button', { name: /open menu/i });
    this.heroPrimaryCtaLink = page.getByRole('link', {
      name: 'Bekijk wedstrijden',
      exact: true,
    });
    this.heroContactCtaLink = page.getByRole('link', {
      name: 'Neem contact op',
      exact: true,
    });
    this.logoLink = header.getByRole('link', { name: /zvc goldgetters/i });
    this.themeToggle = page.getByRole('button', { name: /toggle theme/i });
  }

  async goto() {
    await this.page.goto('/');
  }

  async openNavMenuIfCollapsed() {
    if (await this.navMenuToggle.isVisible()) {
      await this.navMenuToggle.click();
      await expect(this.contactNavLink).toBeVisible();
    }
  }
}
