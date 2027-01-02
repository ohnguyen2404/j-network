import type { ComponentProps } from 'react';

import { FormField } from './form-field';

type NewPasswordFieldProps = Pick<ComponentProps<typeof FormField>, 'name' | 'label' | 'error'>;

/** The input for choosing a password. Password managers offer to create a strong one here. */
export function NewPasswordField(props: NewPasswordFieldProps) {
  return (
    <FormField
      {...props}
      type="password"
      autoComplete="new-password"
      hint="At least 15 characters. Four random words work well."
      required
      minLength={15}
      maxLength={128}
    />
  );
}
