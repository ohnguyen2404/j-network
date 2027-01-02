import { useNavigate } from 'react-router';

import { GoogleButton } from '@/account/google-button';
import { useSignUp } from '@/account/session';
import { FailureMessage } from '@/components/failure-message';
import { FormField } from '@/components/form-field';
import { NewPasswordField } from '@/components/new-password-field';
import { PageCard } from '@/components/page-card';
import { readForm } from '@/components/read-form';
import { TextLink } from '@/components/text-link';
import { Button } from '@/components/ui/button';

export function SignUpPage() {
  const signUp = useSignUp();
  const navigate = useNavigate();

  return (
    <PageCard
      title="Create an account"
      footer={
        <>
          Already have an account? <TextLink to="/login">Log in</TextLink>
        </>
      }
    >
      <GoogleButton />
      <FailureMessage error={signUp.error} />
      <form
        className="space-y-4"
        onSubmit={(event) => {
          const read = readForm(event);
          signUp.mutate(
            { name: read('name'), email: read('email'), password: read('password') },
            {
              // Normally GuestsOnly has already left this page. Without a login, the next step is
              // the login page.
              onSuccess: (account) => {
                if (!account) {
                  void navigate('/login');
                }
              },
            },
          );
        }}
      >
        <FormField
          name="name"
          label="Name"
          hint="Everyone on J-Network can see it."
          autoComplete="name"
          required
          maxLength={100}
          error={signUp.error}
        />
        <FormField
          name="email"
          label="Email"
          hint="Only you can see it."
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          error={signUp.error}
        />
        <NewPasswordField name="password" label="Password" error={signUp.error} />
        <Button type="submit" size="lg" className="w-full" disabled={signUp.isPending}>
          Create account
        </Button>
      </form>
    </PageCard>
  );
}
