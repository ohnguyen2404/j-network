import { screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';

import { fakeApi } from '../test/fake-api';
import { renderApp } from '../test/render-app';

beforeEach(() => {
  fakeApi({});
});

it('shows the home page', async () => {
  renderApp('/');

  expect(await screen.findByRole('heading', { name: 'Welcome to J-Network' })).toBeTruthy();
});

it('explains a wrong address and leads back to the home page', async () => {
  const user = renderApp('/no-such-page');

  await user.click(await screen.findByRole('link', { name: 'Go to the home page' }));

  expect(await screen.findByRole('heading', { name: 'Welcome to J-Network' })).toBeTruthy();
});
