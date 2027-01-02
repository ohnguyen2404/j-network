import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { an, fail, fakeApi, ok } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

it('logs in and shows the home page', async () => {
  const api = fakeApi({ 'POST /auth/login': ok(an) });
  const user = renderApp('/login');

  await user.type(await screen.findByLabelText('Email'), 'an@example.com');
  await user.type(screen.getByLabelText('Password'), 'four random words here{Enter}');

  expect(await screen.findByRole('heading', { name: 'Hello, An' })).toBeTruthy();
  expect(api.sentTo('POST /auth/login')).toEqual([
    { email: 'an@example.com', password: 'four random words here' },
  ]);
});

it('shows why a login failed, and keeps what was typed', async () => {
  fakeApi({ 'POST /auth/login': fail(401, 'WRONG_EMAIL_OR_PASSWORD') });
  const user = renderApp('/login');

  await user.type(await screen.findByLabelText('Email'), 'an@example.com');
  await user.type(screen.getByLabelText('Password'), 'a wrong password{Enter}');

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe('Message of WRONG_EMAIL_OR_PASSWORD');
  expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('an@example.com');
});

it('sends someone who is already logged in to the home page', async () => {
  fakeApi({ 'GET /auth/me': ok(an) });
  renderApp('/login');

  expect(await screen.findByRole('heading', { name: 'Hello, An' })).toBeTruthy();
});
