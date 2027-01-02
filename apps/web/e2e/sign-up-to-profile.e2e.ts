import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { findLinkInEmail } from './mailpit';

test('a new person signs up, confirms the email, logs in again and edits the profile', async ({
  page,
}) => {
  // A new address for each run, so the accounts of earlier runs are not in the way.
  const email = `${randomUUID()}@example.com`;
  const password = 'four random words here';

  // BEST PRACTICE: find things by what a person sees, such as a label or the text of a button. The
  // test then survives a new design, and fails when a field loses its label.
  await page.goto('/');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill('An');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, An' })).toBeVisible();
  await expect(page.getByText(/Please confirm your email address/)).toBeVisible();

  await page.goto(await findLinkInEmail(email));
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await page.getByRole('link', { name: 'Go to J-Network' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, An' })).toBeVisible();
  await expect(page.getByText(/Please confirm your email address/)).toBeHidden();

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('link', { name: 'Log in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();

  await page.getByRole('link', { name: 'An', exact: true }).click();
  await page.getByRole('button', { name: 'Edit profile' }).click();
  await page.getByLabel('Name').fill('An Nguyễn');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'An Nguyễn' })).toBeVisible();

  // After loading the page again, everything comes from the database.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'An Nguyễn' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'An Nguyễn' })).toBeVisible();
});
