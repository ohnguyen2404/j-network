import { useQuery } from '@tanstack/react-query';

import { useAccount } from '@/account/session';
import { FailureMessage } from '@/components/failure-message';
import { DevicesSection } from '@/settings/devices-section';
import { GoogleSection } from '@/settings/google-section';
import { loginMethodsQuery } from '@/settings/login-methods';
import { PasswordSection } from '@/settings/password-section';

export function SettingsPage() {
  const account = useAccount();
  const { data: methods, error } = useQuery(loginMethodsQuery);

  return (
    <div className="space-y-6">
      <title>Settings · J-Network</title>
      <h1 className="text-2xl font-semibold">Settings</h1>
      {!methods && <FailureMessage error={error} />}
      {account && methods && (
        <>
          <PasswordSection account={account} hasPassword={methods.password} />
          <GoogleSection account={account} methods={methods} />
        </>
      )}
      <DevicesSection />
    </div>
  );
}
