import { BadRequestException } from '@nestjs/common';

/**
 * Builds a link to a page of the web app, for an email. The page reads the token and sends it to us
 * with a POST request.
 *
 * BEST PRACTICE: take our own address from the settings, never from the request. The "Host" header
 * is written by the caller. An attacker could ask for an email to you with their own address in it,
 * and your click would bring them the token.
 *
 * BEST PRACTICE: the link only opens a page, and the page's POST uses the token. Many mail programs
 * open every link by themselves to look for viruses, and would use it up before you see it.
 *
 * BEST PRACTICE: put the secret after a "#". Browsers keep that part to themselves: it is not sent
 * to any server, so it can't end up in a log file or in the "Referer" header for another website.
 */
export function createEmailLink(webUrl: string, page: string, token: string): string {
  const link = new URL(page, webUrl);
  link.hash = new URLSearchParams({ token }).toString();
  return link.href;
}

/**
 * One message for every reason. Whether a link is wrong, old or used, the answer for the person is
 * the same: ask for a new one.
 */
export class LinkNotValidException extends BadRequestException {
  constructor() {
    super('This link does not work any more. Please ask for a new one.', {
      errorCode: 'LINK_NOT_VALID',
    });
  }
}
