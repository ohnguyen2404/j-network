import { GoogleButton } from '@/account/google-button';
import { GoogleFailure } from '@/account/google-failure';
import { useLogIn } from '@/account/session';
import { FailureMessage } from '@/components/failure-message';
import { FormField } from '@/components/form-field';
import { PageCard } from '@/components/page-card';
import { readForm } from '@/components/read-form';
import { TextLink } from '@/components/text-link';
import { Button } from '@/components/ui/button';

/** After a login, GuestsOnly notices the account and leaves this page. */
export function LoginPage() {
  const logIn = useLogIn();

  return (
    <PageCard
      title="Log in"
      footer={
        <>
          New here? <TextLink to="/sign-up">Create an account</TextLink>
          <br />
          <TextLink to="/forgot-password">Forgot your password?</TextLink>
        </>
      }
    >
      {logIn.isIdle && <GoogleFailure />}
      <GoogleButton />
      <FailureMessage error={logIn.error} />
      <form
        className="space-y-4"
        onSubmit={(event) => {
          const read = readForm(event);
          logIn.mutate({ email: read('email'), password: read('password') });
        }}
      >
        {/* BEST PRACTICE: tell password managers what each field is, with "autoComplete". They fill in
            long, different passwords for each website, and only on the website they belong to. */}
        <FormField
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          required
          error={logIn.error}
        />
        <FormField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          error={logIn.error}
        />
        <Button type="submit" size="lg" className="w-full" disabled={logIn.isPending}>
          Log in
        </Button>
      </form>
    </PageCard>
  );
}
