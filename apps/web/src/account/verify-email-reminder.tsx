import { useMutation } from '@tanstack/react-query';

import { callApi } from '@/api/call-api';
import { FailureMessage } from '@/components/failure-message';
import { Notice } from '@/components/notice';
import { Button } from '@/components/ui/button';

export function VerifyEmailReminder({ email }: { email: string }) {
  const resend = useMutation({ mutationFn: () => callApi('POST', '/auth/resend-verification') });

  return (
    <div className="mb-8 space-y-3">
      <Notice>
        {resend.isSuccess
          ? `An email is on its way to ${email}. It can take a minute.`
          : `Please confirm your email address. We sent a link to ${email}.`}
      </Notice>
      <FailureMessage error={resend.error} />
      {!resend.isSuccess && (
        <Button variant="outline" disabled={resend.isPending} onClick={() => resend.mutate()}>
          Send the email again
        </Button>
      )}
    </div>
  );
}
