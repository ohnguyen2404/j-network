import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { an, fail, fakeApi, ok } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

async function fillIn(user: UserEvent) {
  await user.type(await screen.findByLabelText('Name'), 'An');
  await user.type(screen.getByLabelText('Email'), 'an@example.com');
  await user.type(screen.getByLabelText('Password'), 'four random words here');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
}

it('creates an account and logs in', async () => {
  const api = fakeApi({ 'POST /auth/sign-up': ok(an), 'POST /auth/login': ok(an) });

  await fillIn(renderApp('/sign-up'));

  expect(await screen.findByRole('heading', { name: 'Hello, An' })).toBeTruthy();
  expect(api.sentTo('POST /auth/sign-up')).toEqual([
    { name: 'An', email: 'an@example.com', password: 'four random words here' },
  ]);
});

it('shows an error of the server beside the right field', async () => {
  const details = [{ field: 'name', message: 'Must not contain control characters' }];
  fakeApi({ 'POST /auth/sign-up': fail(400, 'VALIDATION_FAILED', { details }) });

  await fillIn(renderApp('/sign-up'));

  await screen.findByText('Must not contain control characters');
  const name = screen.getByRole('textbox', { name: 'Name', description: details[0]?.message });
  expect(name.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('false');
});

it('goes to the login page when the account exists but the login fails', async () => {
  fakeApi({
    'POST /auth/sign-up': ok(an),
    'POST /auth/login': fail(429, 'TOO_MANY_REQUESTS'),
  });

  await fillIn(renderApp('/sign-up'));

  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
});
