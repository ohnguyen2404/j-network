import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { an, fail, fakeApi, ok } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

const binh = { id: '0199aaaa-0000-7000-8000-000000000002', name: 'Bình' };
const myProfile = `/profiles/${an.id}`;

it('shows the profile of someone else, without a way to edit it', async () => {
  fakeApi({ 'GET /auth/me': ok(an), [`GET /profiles/${binh.id}`]: ok(binh) });
  renderApp(`/profiles/${binh.id}`);

  expect(await screen.findByRole('heading', { name: 'Bình' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
});

it('edits your own name, on the page and in the header', async () => {
  const renamed = { id: an.id, name: 'An Nguyễn' };
  const api = fakeApi({
    'GET /auth/me': ok(an),
    [`GET ${myProfile}`]: ok({ id: an.id, name: 'An' }),
    [`PATCH ${myProfile}`]: ok(renamed),
  });
  const user = renderApp('/');

  await user.click(await screen.findByRole('link', { name: 'An' }));
  await user.click(await screen.findByRole('button', { name: 'Edit profile' }));
  const name = screen.getByLabelText('Name');
  await user.clear(name);
  await user.type(name, ' An Nguyễn ');
  api.answers['GET /auth/me'] = ok({ ...an, name: renamed.name });
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByRole('heading', { name: 'An Nguyễn' })).toBeTruthy();
  expect(await screen.findByRole('link', { name: 'An Nguyễn' })).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
  expect(api.sentTo(`PATCH ${myProfile}`)).toEqual([{ name: ' An Nguyễn ' }]);
});

it('keeps the form open when saving fails', async () => {
  fakeApi({
    'GET /auth/me': ok(an),
    [`GET ${myProfile}`]: ok({ id: an.id, name: 'An' }),
    [`PATCH ${myProfile}`]: fail(403, 'NOT_YOUR_PROFILE'),
  });
  const user = renderApp(myProfile);

  await user.click(await screen.findByRole('button', { name: 'Edit profile' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Message of NOT_YOUR_PROFILE');
  expect(screen.getByLabelText('Name')).toBeTruthy();
});

it.each([
  [404, 'PROFILE_NOT_FOUND'],
  [400, 'VALIDATION_FAILED'],
])('explains that a profile does not exist (%s)', async (status, code) => {
  fakeApi({ 'GET /auth/me': ok(an), 'GET /profiles/wrong': fail(status, code) });
  renderApp('/profiles/wrong');

  expect(await screen.findByRole('heading', { name: 'This page does not exist' })).toBeTruthy();
});

it('asks a visitor to log in, and then opens the profile', async () => {
  const api = fakeApi({ 'POST /auth/login': ok(an), [`GET /profiles/${binh.id}`]: ok(binh) });
  const user = renderApp(`/profiles/${binh.id}`);

  await user.type(await screen.findByLabelText('Email'), 'an@example.com');
  await user.type(screen.getByLabelText('Password'), 'four random words here{Enter}');

  expect(await screen.findByRole('heading', { name: 'Bình' })).toBeTruthy();
  expect(api.sentTo('POST /auth/login')).toHaveLength(1);
});

it('notices that the session has ended, whichever request finds out', async () => {
  fakeApi({
    'GET /auth/me': ok(an),
    [`GET /profiles/${binh.id}`]: fail(401, 'NOT_LOGGED_IN'),
  });
  renderApp(`/profiles/${binh.id}`);

  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
});

it('logs out to the home page, not to a page for the next person', async () => {
  fakeApi({
    'GET /auth/me': ok(an),
    [`GET ${myProfile}`]: ok({ id: an.id, name: 'An' }),
    'POST /auth/logout': ok(),
  });
  const user = renderApp(myProfile);

  await user.click(await screen.findByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { name: 'Welcome to J-Network' })).toBeTruthy();
});
