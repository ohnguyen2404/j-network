import { expect } from '@playwright/test';

const MAILPIT_API = 'http://127.0.0.1:8025/api/v1';

/** Waits for the email to this address and returns the link in it. */
export async function findLinkInEmail(address: string): Promise<string> {
  const search = `${MAILPIT_API}/search?query=${encodeURIComponent(`to:${address}`)}`;
  let id = '';
  // BEST PRACTICE: ask again until the email is there. The API sends it in the background, and a
  // fixed pause would be too short on a slow computer and wasted time on a fast one.
  await expect
    .poll(async () => {
      const found: { messages: { ID: string }[] } = await (await fetch(search)).json();
      id = found.messages[0]?.ID ?? '';
      return id;
    })
    .not.toBe('');

  const email: { Text: string } = await (await fetch(`${MAILPIT_API}/message/${id}`)).json();
  const link = /https?:\S+/.exec(email.Text)?.[0];
  if (link === undefined) {
    throw new Error(`The email to ${address} has no link`);
  }
  return link;
}
