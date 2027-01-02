import { useMutation, useQueryClient } from '@tanstack/react-query';

import { INCOMPLETE_LINK, useLinkToken } from '@/account/link-token';
import { accountQuery } from '@/account/session';
import { callApi } from '@/api/call-api';
import { FailureMessage } from '@/components/failure-message';
import { NewPasswordField } from '@/components/new-password-field';
import { Notice } from '@/components/notice';
import { PageCard } from '@/components/page-card';
import { readForm } from '@/components/read-form';
import { TextLink } from '@/components/text-link';
import { Button } from '@/components/ui/button';

/** Opened from the link in the "forgot password" email. */
export function ResetPasswordPage() {
  const token = useLinkToken();
  const client = useQueryClient();
  const reset = useMutation({
    mutationFn: (body: { token: string; password: string }) =>
      callApi('POST', '/auth/reset-password', body),
    // The server has logged out every device of this account. If someone is logged in here, ask again
    // who it is.
    onSuccess: () => client.invalidateQueries(accountQuery),
  });

  if (reset.isSuccess) {
    return (
      <PageCard title="Choose a new password">
        <Notice>Your password is changed, and all your devices are logged out.</Notice>
        <TextLink to="/login">Log in with the new password</TextLink>
      </PageCard>
    );
  }
  return (
    <PageCard
      title="Choose a new password"
      footer={<TextLink to="/forgot-password">Ask for a new link</TextLink>}
    >
      <FailureMessage error={token === null ? new Error(INCOMPLETE_LINK) : reset.error} />
      {token !== null && (
        <form
          className="space-y-4"
          onSubmit={(event) => reset.mutate({ token, password: readForm(event)('password') })}
        >
          <NewPasswordField name="password" label="New password" error={reset.error} />
          <Button type="submit" size="lg" className="w-full" disabled={reset.isPending}>
            Save the password
          </Button>
        </form>
      )}
    </PageCard>
  );
}
