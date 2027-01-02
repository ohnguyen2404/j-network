import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { an, fail, fakeApi, ok } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

it('greets the person who is logged in', async () => {
  fakeApi({ 'GET /auth/me': ok(an) });
  renderApp();

  expect(await screen.findByRole('heading', { name: 'Hello, An' })).toBeTruthy();
});

it('logs out', async () => {
  const api = fakeApi({ 'GET /auth/me': ok(an), 'POST /auth/logout': ok() });
  const user = renderApp();

  await user.click(await screen.findByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { name: 'Welcome to J-Network' })).toBeTruthy();
  expect(screen.queryByText('An')).toBeNull();
  expect(api.sentTo('POST /auth/logout')).toHaveLength(1);
});

it('stays logged in on the page when logging out fails', async () => {
  fakeApi({ 'GET /auth/me': ok(an), 'POST /auth/logout': fail(500, 'INTERNAL_SERVER_ERROR') });
  const user = renderApp();

  await user.click(await screen.findByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('button', { name: 'Log out failed. Try again' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Hello, An' })).toBeTruthy();
});

it('offers to try again when the server can’t be reached', async () => {
  const api = fakeApi({ 'GET /auth/me': fail(403, 'FORBIDDEN') });
  const user = renderApp();

  const tryAgain = await screen.findByRole('button', { name: 'Try again' });
  api.answers['GET /auth/me'] = ok(an);
  await user.click(tryAgain);

  await vi.waitFor(() => expect(screen.getByRole('heading', { name: 'Hello, An' })).toBeTruthy());
});
