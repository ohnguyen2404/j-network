import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Close the app after each test, so the next one starts with an empty page.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
