import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { fakeApi } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

it.each(['/login', '/sign-up'])('offers Google on %s', async (page) => {
  fakeApi({});
  renderApp(page);

  const button = await screen.findByRole('link', { name: 'Continue with Google' });
  expect(button.getAttribute('href')).toBe('/api/auth/google');
});

it('explains why someone came back from Google without being logged in', async () => {
  fakeApi({});
  renderApp('/login?error=EMAIL_ALREADY_USED');

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Log in with your password');
});

it.each(['Call%20this%20number', 'constructor'])(
  'never shows the text of the address itself (%s)',
  async (text) => {
    fakeApi({});
    renderApp(`/login?error=${text}`);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Signing in with Google did not work. Please try again.');
  },
);
