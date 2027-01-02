import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { an, fail, fakeApi, ok } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';
import { leaveTo } from '../settings/leave-to';

// jsdom can't leave the page, so we only check where the app wants to go.
vi.mock('../settings/leave-to');

const METHODS = 'GET /auth/login-methods';
const passwordOnly = ok({ password: true, google: false });
const googleOnly = ok({ password: false, google: true });
const both = ok({ password: true, google: true });

beforeEach(() => {
  vi.mocked(leaveTo).mockReset();
});

describe('Password', () => {
  it('changes the password', async () => {
    const api = fakeApi({
      'GET /auth/me': ok(an),
      [METHODS]: passwordOnly,
      'POST /auth/change-password': ok(),
    });
    const user = renderApp('/settings');

    await user.type(await screen.findByLabelText('Current password'), 'four random words here');
    await user.type(screen.getByLabelText('New password'), 'five other random words here');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    await screen.findByText('Your password is saved. Your other devices are logged out.');
    expect(screen.getByLabelText<HTMLInputElement>('New password').value).toBe('');
    expect(api.sentTo('POST /auth/change-password')).toEqual([
      {
        currentPassword: 'four random words here',
        newPassword: 'five other random words here',
      },
    ]);
  });

  it('lets someone who signed up with Google set a first password', async () => {
    const api = fakeApi({
      'GET /auth/me': ok(an),
      [METHODS]: googleOnly,
      'POST /auth/change-password': ok(),
    });
    const user = renderApp('/settings');

    await user.type(await screen.findByLabelText('New password'), 'five other random words here');
    expect(screen.queryByLabelText('Current password')).toBeNull();
    api.answers[METHODS] = both;
    await user.click(screen.getByRole('button', { name: 'Set a password' }));

    // Now there is a password, so the page changes.
    await screen.findByLabelText('Current password');
    expect(screen.getByRole('button', { name: 'Unlink Google' })).toBeTruthy();
    expect(api.sentTo('POST /auth/change-password')).toEqual([
      { newPassword: 'five other random words here' },
    ]);
  });
});

describe('Google', () => {
  it('sends the person to Google after the password', async () => {
    const api = fakeApi({
      'GET /auth/me': ok(an),
      [METHODS]: passwordOnly,
      'POST /auth/google/link': ok({ url: 'https://accounts.google.com/somewhere' }),
    });
    const user = renderApp('/settings');

    const password = await screen.findByLabelText('Your J-Network password');
    await user.type(password, 'four random words here');
    await user.click(screen.getByRole('button', { name: 'Link Google' }));

    await vi.waitFor(() =>
      expect(leaveTo).toHaveBeenCalledWith('https://accounts.google.com/somewhere'),
    );
    expect(api.sentTo('POST /auth/google/link')).toEqual([{ password: 'four random words here' }]);
  });

  it('stays here when the password is wrong', async () => {
    fakeApi({
      'GET /auth/me': ok(an),
      [METHODS]: passwordOnly,
      'POST /auth/google/link': fail(403, 'WRONG_PASSWORD'),
    });
    const user = renderApp('/settings');

    await user.type(await screen.findByLabelText('Your J-Network password'), 'wrong{Enter}');

    expect((await screen.findByRole('alert')).textContent).toBe('Message of WRONG_PASSWORD');
    expect(leaveTo).not.toHaveBeenCalled();
  });

  it('unlinks Google', async () => {
    const api = fakeApi({
      'GET /auth/me': ok(an),
      [METHODS]: both,
      'POST /auth/google/unlink': ok(),
    });
    const user = renderApp('/settings');

    const password = await screen.findByLabelText('Your J-Network password');
    await user.type(password, 'four random words here');
    api.answers[METHODS] = passwordOnly;
    await user.click(screen.getByRole('button', { name: 'Unlink Google' }));

    expect(await screen.findByRole('button', { name: 'Link Google' })).toBeTruthy();
    expect(api.sentTo('POST /auth/google/unlink')).toHaveLength(1);
  });

  it('does not offer what the server would refuse', async () => {
    fakeApi({ 'GET /auth/me': ok({ ...an, emailVerified: false }), [METHODS]: passwordOnly });
    renderApp('/settings');

    await screen.findByText(/Confirm your email address first/);
    expect(screen.queryByRole('button', { name: 'Link Google' })).toBeNull();
  });

  it('explains why linking failed after the trip to Google', async () => {
    fakeApi({ 'GET /auth/me': ok(an), [METHODS]: passwordOnly });
    renderApp('/settings?error=GOOGLE_ACCOUNT_USED_BY_SOMEONE_ELSE');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This Google account belongs to another J-Network account.',
    );
  });
});

it('logs out on all devices', async () => {
  const api = fakeApi({
    'GET /auth/me': ok(an),
    [METHODS]: passwordOnly,
    'POST /auth/logout-all': ok(),
  });
  const user = renderApp('/settings');

  await user.click(await screen.findByRole('button', { name: 'Log out on all devices' }));

  expect(await screen.findByRole('heading', { name: 'Welcome to J-Network' })).toBeTruthy();
  expect(api.sentTo('POST /auth/logout-all')).toHaveLength(1);
});
