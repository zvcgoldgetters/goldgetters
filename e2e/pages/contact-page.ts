import { expect, type Locator, type Page } from '@playwright/test';

export class ContactPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly categoryAlgemeen: Locator;
  readonly categoryWedstrijdaanvraag: Locator;
  readonly categoryWebsite: Locator;
  readonly subjectInput: Locator;
  readonly messageInput: Locator;
  readonly submitButton: Locator;
  readonly successStatus: Locator;
  readonly errorAlert: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', {
      name: 'Praat met de club',
      level: 1,
    });
    this.nameInput = page.getByRole('textbox', { name: /naam/i });
    this.emailInput = page.getByRole('textbox', { name: /e-mailadres/i });
    this.categoryAlgemeen = page.getByRole('radio', { name: 'Algemeen' });
    this.categoryWedstrijdaanvraag = page.getByRole('radio', {
      name: 'Wedstrijdaanvraag',
    });
    this.categoryWebsite = page.getByRole('radio', { name: 'Website' });
    this.subjectInput = page.getByRole('textbox', { name: /onderwerp/i });
    this.messageInput = page.getByRole('textbox', { name: /bericht/i });
    this.submitButton = page
      .getByRole('button')
      .filter({ hasText: /verzend bericht|bericht verzonden/i });
    this.successStatus = page
      .getByRole('status')
      .filter({ hasText: /bericht verzonden/i });
    this.errorAlert = page
      .getByRole('alert')
      .filter({ hasText: /uw bericht kon niet worden verzonden/i });
  }

  async goto() {
    await this.page.goto('/contact');
  }

  async fillField(field: Locator, value: string) {
    await field.click();
    await field.clear();
    await field.pressSequentially(value);
    await expect(field).toHaveValue(value);
  }

  async fillValidForm() {
    await this.fillField(this.nameInput, 'Test User');
    await this.fillField(this.emailInput, 'test@example.com');
    await this.fillField(this.subjectInput, 'Vraag over trainingen');
    await this.fillField(
      this.messageInput,
      'Kunnen jullie trainingsuren delen?',
    );
  }
}
