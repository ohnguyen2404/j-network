import type { Account, ChangePassword } from '@j-network/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { callApi } from '@/api/call-api';
import { FailureMessage } from '@/components/failure-message';
import { FormField } from '@/components/form-field';
import { NewPasswordField } from '@/components/new-password-field';
import { Notice } from '@/components/notice';
import { readForm } from '@/components/read-form';
import { Button } from '@/components/ui/button';

import { loginMethodsQuery } from './login-methods';
import { SettingsSection } from './settings-section';

interface PasswordSectionProps {
  account: Account;
  /** False for someone who signed up with Google. They choose their first password here. */
  hasPassword: boolean;
}

export function PasswordSection({ account, hasPassword }: PasswordSectionProps) {
  const form = useRef<HTMLFormElement>(null);
  const client = useQueryClient();
  const change = useMutation({
    mutationFn: (body: ChangePassword) => callApi('POST', '/auth/change-password', body),
    onSuccess: () => {
      form.current?.reset();
      return client.invalidateQueries(loginMethodsQuery);
    },
  });

  return (
    <SettingsSection title="Password">
      {change.isSuccess && (
        <Notice>Your password is saved. Your other devices are logged out.</Notice>
      )}
      <FailureMessage error={change.error} />
      <form
        ref={form}
        className="space-y-4"
        onSubmit={(event) => {
          const read = readForm(event);
          change.mutate({
            ...(hasPassword && { currentPassword: read('currentPassword') }),
            newPassword: read('newPassword'),
          });
        }}
      >
        {/* Nobody sees this field. It tells a password manager which saved login to update. */}
        <input type="text" autoComplete="username" value={account.email} readOnly hidden />
        {hasPassword && (
          <FormField
            name="currentPassword"
            label="Current password"
            type="password"
            autoComplete="current-password"
            required
            error={change.error}
          />
        )}
        <NewPasswordField name="newPassword" label="New password" error={change.error} />
        <Button type="submit" disabled={change.isPending}>
          {hasPassword ? 'Change password' : 'Set a password'}
        </Button>
      </form>
    </SettingsSection>
  );
}
