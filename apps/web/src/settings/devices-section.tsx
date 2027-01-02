import { useLogOut } from '@/account/session';
import { FailureMessage } from '@/components/failure-message';
import { Button } from '@/components/ui/button';

import { SettingsSection } from './settings-section';

export function DevicesSection() {
  const logOutAll = useLogOut('/auth/logout-all');

  return (
    <SettingsSection title="Your devices">
      <p className="text-muted-foreground">
        Did you lose a phone, or forget to log out somewhere? This ends the login on all your
        devices, including this one.
      </p>
      <FailureMessage error={logOutAll.error} />
      <Button variant="outline" disabled={logOutAll.isPending} onClick={() => logOutAll.mutate()}>
        Log out on all devices
      </Button>
    </SettingsSection>
  );
}
