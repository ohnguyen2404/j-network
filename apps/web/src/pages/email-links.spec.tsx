import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { an, fail, fakeApi, ok } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

describe('Verifying an email', () => {
  it('sends the token only after a click', async () => {
    const api = fakeApi({ 'POST /auth/verify-email': ok() });
    const user = renderApp('/verify-email#token=abc-123');

    const confirm = await screen.findByRole('button', { name: 'Confirm my email' });
    expect(api.sentTo('POST /auth/verify-email')).toEqual([]);
    await user.click(confirm);

    await screen.findByText('Thank you. Your email address is confirmed.');
    expect(api.sentTo('POST /auth/verify-email')).toEqual([{ token: 'abc-123' }]);
  });

  it('shows that a link no longer works', async () => {
    fakeApi({ 'POST /auth/verify-email': fail(400, 'LINK_NOT_VALID') });
    const user = renderApp('/verify-email#token=abc-123');

    await user.click(await screen.findByRole('button', { name: 'Confirm my email' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Message of LINK_NOT_VALID');
  });

  it('reminds people until they have done it', async () => {
    const api = fakeApi({
      'GET /auth/me': ok({ ...an, emailVerified: false }),
      'POST /auth/resend-verification': ok(),
    });
    const user = renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Send the email again' }));

    await screen.findByText(/An email is on its way to an@example.com/);
    expect(api.sentTo('POST /auth/resend-verification')).toHaveLength(1);
  });

  it('does not remind people who have done it', async () => {
    fakeApi({ 'GET /auth/me': ok(an) });
    renderApp('/');

    await screen.findByRole('heading', { name: 'Hello, An' });
    expect(screen.queryByText(/Please confirm your email address/)).toBeNull();
  });
});

describe('Resetting a password', () => {
  it('asks for a link, and does not say whether the account exists', async () => {
    const api = fakeApi({ 'POST /auth/forgot-password': ok() });
    const user = renderApp('/login');

    await user.click(await screen.findByRole('link', { name: 'Forgot your password?' }));
    await user.type(await screen.findByLabelText('Email'), 'an@example.com{Enter}');

    await screen.findByText(/^If an@example.com has an account/);
    expect(api.sentTo('POST /auth/forgot-password')).toEqual([{ email: 'an@example.com' }]);
  });

  it('saves the new password, and then knows that this device is logged out', async () => {
    const api = fakeApi({ 'GET /auth/me': ok(an), 'POST /auth/reset-password': ok() });
    const user = renderApp('/reset-password#token=abc-123');

    await user.type(await screen.findByLabelText('New password'), 'five other random words here');
    api.answers['GET /auth/me'] = fail(401, 'NOT_LOGGED_IN');
    await user.click(screen.getByRole('button', { name: 'Save the password' }));
    await user.click(await screen.findByRole('link', { name: 'Log in with the new password' }));

    await screen.findByRole('heading', { name: 'Log in' });
    expect(api.sentTo('POST /auth/reset-password')).toEqual([
      { token: 'abc-123', password: 'five other random words here' },
    ]);
  });
});

it.each(['/verify-email', '/reset-password'])(
  'explains a link without a token (%s)',
  async (page) => {
    fakeApi({});
    renderApp(page);

    expect((await screen.findByRole('alert')).textContent).toContain('This link is not complete');
  },
);
