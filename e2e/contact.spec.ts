import { test, expect } from './fixtures';
import { ContactPage } from './pages/contact-page';

const SUCCESS_STATUS = 200;
const SERVER_ERROR_STATUS = 500;

test('contact form shows validation errors and focuses the first invalid field', async ({
  page,
}) => {
  const contactPage = new ContactPage(page);

  await contactPage.goto();
  await expect(contactPage.heading).toBeVisible();
  await expect(contactPage.categoryAlgemeen).toBeChecked();
  await expect(page.getByText('Voor vragen over de club.')).toBeVisible();

  await contactPage.submitButton.click();

  await expect(contactPage.nameInput).toBeFocused();
  await expect(contactPage.nameInput).toHaveAttribute(
    'aria-describedby',
    'name-error',
  );
  await expect(page.getByText('Vul uw naam in.')).toBeVisible();
  await expect(page.getByText('Vul uw e-mailadres in.')).toBeVisible();
  await expect(page.getByText('Vul een onderwerp in.')).toBeVisible();
  await expect(page.getByText('Vul uw bericht in.')).toBeVisible();
});

test('contact form shows invalid email validation message and focuses email', async ({
  page,
}) => {
  const contactPage = new ContactPage(page);

  await contactPage.goto();
  await contactPage.fillField(contactPage.nameInput, 'Test User');
  // Valid for native email input, but rejected by app validation (missing dot in domain).
  await contactPage.fillField(contactPage.emailInput, 'test@localhost');
  await contactPage.fillField(contactPage.subjectInput, 'Onderwerp');
  await contactPage.fillField(contactPage.messageInput, 'Een geldig bericht');

  await contactPage.submitButton.click();

  await expect(contactPage.emailInput).toBeFocused();
  await expect(page.getByText('Vul een geldig e-mailadres in.')).toBeVisible();
});

test('contact category radio group supports keyboard changes without clearing input', async ({
  page,
}) => {
  const contactPage = new ContactPage(page);

  await contactPage.goto();
  await contactPage.fillField(contactPage.nameInput, 'Test User');
  await contactPage.categoryAlgemeen.focus();
  await page.keyboard.press('ArrowDown');

  await expect(contactPage.categoryWedstrijdaanvraag).toBeChecked();
  await expect(contactPage.categoryWedstrijdaanvraag).toBeFocused();
  await expect(
    page.getByText(
      'Wilt u een vriendschappelijke wedstrijd spelen? Vermeld de naam van uw ploeg.',
    ),
  ).toBeVisible();
  await expect(contactPage.nameInput).toHaveValue('Test User');

  await page.keyboard.press('ArrowDown');
  await expect(contactPage.categoryWebsite).toBeChecked();
  await expect(
    page.getByText('Meld een probleem of geef een suggestie voor de website.'),
  ).toBeVisible();
  await expect(contactPage.nameInput).toHaveValue('Test User');
});

test('contact form confirms successful delivery and prevents accidental resend', async ({
  page,
}) => {
  const contactPage = new ContactPage(page);

  await page.route('**/api/contact', async (route) => {
    await route.fulfill({
      status: SUCCESS_STATUS,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'E-mail succesvol verzonden' }),
    });
  });

  await contactPage.goto();
  await contactPage.fillValidForm();
  await contactPage.categoryWedstrijdaanvraag.check();

  const requestPromise = page.waitForRequest(
    (req) => req.url().includes('/api/contact') && req.method() === 'POST',
  );
  const successResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/contact') &&
      response.request().method() === 'POST' &&
      response.status() === SUCCESS_STATUS,
  );
  await contactPage.submitButton.click();
  const [request] = await Promise.all([requestPromise, successResponse]);

  const payload = request.postDataJSON() as { category?: unknown };
  expect(payload.category).toBe('wedstrijdaanvraag');
  await expect(contactPage.successStatus).toBeVisible();
  await expect(
    contactPage.successStatus.getByText('Bericht verzonden'),
  ).toBeVisible();
  await expect(
    contactPage.successStatus.getByText(
      /u hoeft het niet opnieuw te verzenden/i,
    ),
  ).toBeVisible();
  await expect(contactPage.submitButton).toBeDisabled();
  await expect(contactPage.nameInput).toHaveValue('');
  await expect(contactPage.emailInput).toHaveValue('');
  await expect(contactPage.subjectInput).toHaveValue('');
  await expect(contactPage.messageInput).toHaveValue('');
  await expect(contactPage.categoryAlgemeen).toBeChecked();

  await contactPage.fillField(contactPage.nameInput, 'Another User');
  await expect(contactPage.successStatus).toBeHidden();
  await expect(contactPage.submitButton).toBeEnabled();
});

test('contact form preserves values and category when API request fails', async ({
  page,
}) => {
  const contactPage = new ContactPage(page);

  await page.route('**/api/contact', async (route) => {
    await route.fulfill({
      status: SERVER_ERROR_STATUS,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Interne serverfout' }),
    });
  });

  await contactPage.goto();
  await contactPage.fillValidForm();
  await contactPage.categoryWebsite.check();

  const errorResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/contact') &&
      response.request().method() === 'POST' &&
      response.status() === SERVER_ERROR_STATUS,
  );
  await contactPage.submitButton.click();
  await errorResponse;

  await expect(contactPage.errorAlert).toBeVisible();
  await expect(contactPage.nameInput).toHaveValue('Test User');
  await expect(contactPage.emailInput).toHaveValue('test@example.com');
  await expect(contactPage.categoryWebsite).toBeChecked();
  await expect(contactPage.subjectInput).toHaveValue('Vraag over trainingen');
  await expect(contactPage.messageInput).toHaveValue(
    'Kunnen jullie trainingsuren delen?',
  );
});

test('contact page fits cleanly without horizontal overflow', async ({
  page,
}) => {
  const contactPage = new ContactPage(page);

  await contactPage.goto();
  await expect(contactPage.heading).toBeVisible();
  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test('contact submit button shows its keyboard focus outline in both themes', async ({
  page,
}) => {
  const contactPage = new ContactPage(page);
  const html = page.locator('html');

  await contactPage.goto();

  await [false, true].reduce<Promise<void>>(
    (previous, isDark) =>
      previous.then(async () => {
        await html.evaluate((element, dark) => {
          element.classList.toggle('dark', dark);
        }, isDark);

        await contactPage.messageInput.focus();
        await page.keyboard.press('Tab');

        await expect(contactPage.submitButton).toBeFocused();
        await expect(contactPage.submitButton).toHaveCSS(
          'outline-style',
          'solid',
        );
        await expect(contactPage.submitButton).toHaveCSS(
          'outline-width',
          '2px',
        );
        await expect(contactPage.submitButton).toHaveCSS(
          'outline-offset',
          '2px',
        );
        await expect(contactPage.submitButton).toHaveCSS(
          'outline-color',
          isDark ? 'rgb(212, 175, 55)' : 'rgb(17, 17, 17)',
        );
      }),
    Promise.resolve(),
  );
});
