import { useMutation } from '@tanstack/react-query';

import { callApi } from '@/api/call-api';
import { FailureMessage } from '@/components/failure-message';
import { FormField } from '@/components/form-field';
import { Notice } from '@/components/notice';
import { PageCard } from '@/components/page-card';
import { readForm } from '@/components/read-form';
import { TextLink } from '@/components/text-link';
import { Button } from '@/components/ui/button';

export function ForgotPasswordPage() {
  const sendLink = useMutation({
    mutationFn: (body: { email: string }) => callApi('POST', '/auth/forgot-password', body),
  });

  return (
    <PageCard title="Forgot your password?" footer={<TextLink to="/login">Back to login</TextLink>}>
      <FailureMessage error={sendLink.error} />
      {sendLink.isSuccess ? (
        // BEST PRACTICE: say "if". The server doesn't tell us whether the address has an account,
        // because a stranger could then find out who is on J-Network. The page must not guess either.
        <Notice>
          If {sendLink.variables.email} has an account, an email with a link is on its way.
        </Notice>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => sendLink.mutate({ email: readForm(event)('email') })}
        >
          <FormField
            name="email"
            label="Email"
            hint="We will send you a link to choose a new password."
            type="email"
            autoComplete="username"
            required
            error={sendLink.error}
          />
          <Button type="submit" size="lg" className="w-full" disabled={sendLink.isPending}>
            Send the link
          </Button>
        </form>
      )}
    </PageCard>
  );
}
