import { useMutation, useQueryClient } from '@tanstack/react-query';

import { INCOMPLETE_LINK, useLinkToken } from '@/account/link-token';
import { accountQuery } from '@/account/session';
import { callApi } from '@/api/call-api';
import { FailureMessage } from '@/components/failure-message';
import { Notice } from '@/components/notice';
import { PageCard } from '@/components/page-card';
import { TextLink } from '@/components/text-link';
import { Button } from '@/components/ui/button';

/**
 * Opened from the link in the verification email.
 *
 * BEST PRACTICE: wait for a click, and don't send the token when the page opens. Some mail programs
 * open links by themselves to look for viruses, and even run the scripts on the page. They would
 * confirm an address that its owner has never looked at.
 */
export function VerifyEmailPage() {
  const token = useLinkToken();
  const client = useQueryClient();
  const verify = useMutation({
    mutationFn: (body: { token: string }) => callApi('POST', '/auth/verify-email', body),
    // The person may be logged in here, and then the account has just changed.
    onSuccess: () => client.invalidateQueries(accountQuery),
  });

  if (verify.isSuccess) {
    return (
      <PageCard title="Confirm your email">
        <Notice>Thank you. Your email address is confirmed.</Notice>
        <TextLink to="/">Go to J-Network</TextLink>
      </PageCard>
    );
  }
  return (
    <PageCard title="Confirm your email">
      <FailureMessage error={token === null ? new Error(INCOMPLETE_LINK) : verify.error} />
      {token !== null && (
        <>
          <p className="text-muted-foreground">
            One click, and we know that this email address is yours.
          </p>
          <Button
            size="lg"
            className="w-full"
            disabled={verify.isPending}
            onClick={() => verify.mutate({ token })}
          >
            Confirm my email
          </Button>
        </>
      )}
    </PageCard>
  );
}
