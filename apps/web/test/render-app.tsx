import { render } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';

import { App } from '../src/app';
import { routes } from '../src/routes';

/** Opens the whole app at an address, as a person would, and returns that person's mouse and keys. */
export function renderApp(address = '/'): UserEvent {
  render(<App router={createMemoryRouter(routes, { initialEntries: [address] })} />);
  return userEvent.setup();
}
