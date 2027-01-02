import type { Account, GoogleUrl, LoginMethods } from '@j-network/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { GoogleFailure } from '@/account/google-failure';
import { callApi } from '@/api/call-api';
import { FailureMessage } from '@/components/failure-message';
import { FormField } from '@/components/form-field';
import { readForm } from '@/components/read-form';
import { Button } from '@/components/ui/button';

import { leaveTo } from './leave-to';
import { loginMethodsQuery } from './login-methods';
import { SettingsSection } from './settings-section';

interface GoogleSectionProps {
  account: Account;
  methods: LoginMethods;
}

export function GoogleSection({ account, methods }: GoogleSectionProps) {
  const client = useQueryClient();
  const link = useMutation({
    mutationFn: (password: string) => callApi<GoogleUrl>('POST', '/auth/google/link', { password }),
    // At Google, the person chooses the account. Google then brings them back to this page.
    onSuccess: ({ url }) => leaveTo(url),
  });
  const unlink = useMutation({
    mutationFn: (password: string) => callApi('POST', '/auth/google/unlink', { password }),
    onSuccess: () => client.invalidateQueries(loginMethodsQuery),
  });

  return (
    <SettingsSection title="Google">
      {link.isIdle && unlink.isIdle && <GoogleFailure />}
      <p className="text-muted-foreground">
        {methods.google
          ? 'Your Google account is linked. You can use it to log in.'
          : 'Link your Google account to log in without your password.'}
      </p>
      {!methods.password && <p>Set a password first if you want to unlink Google.</p>}
      {methods.password && methods.google && (
        <ConfirmPasswordForm key="unlink" action="Unlink Google" request={unlink} />
      )}
      {methods.password && !methods.google && !account.emailVerified && (
        <p>Confirm your email address first. The link is in the email we sent you.</p>
      )}
      {methods.password && !methods.google && account.emailVerified && (
        <ConfirmPasswordForm key="link" action="Link Google" request={link} />
      )}
    </SettingsSection>
  );
}

interface ConfirmPasswordFormProps {
  action: string;
  request: { error: Error | null; isPending: boolean; mutate: (password: string) => void };
}

/** The server asks for the password again, because this changes who can get into the account. */
function ConfirmPasswordForm({ action, request }: ConfirmPasswordFormProps) {
  return (
    <form className="space-y-4" onSubmit={(event) => request.mutate(readForm(event)('password'))}>
      <FailureMessage error={request.error} />
      <FormField
        name="password"
        label="Your J-Network password"
        type="password"
        autoComplete="current-password"
        required
        error={request.error}
      />
      <Button type="submit" variant="outline" disabled={request.isPending}>
        {action}
      </Button>
    </form>
  );
}
