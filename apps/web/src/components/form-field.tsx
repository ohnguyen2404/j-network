import { type ComponentProps, useId } from 'react';

import { ApiFailure } from '@/api/call-api';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface FormFieldProps extends Omit<ComponentProps<typeof Input>, 'id'> {
  /** The same name as in the API, so that its errors find the right input. */
  name: string;
  label: string;
  hint?: string;
  /** The error of the whole request. The field picks out the part about itself. */
  error: Error | null;
}

/**
 * One input with its label, hint and error.
 *
 * BEST PRACTICE: the rules for a valid value live on the server, which checks every request. The
 * attributes here, such as "required" and "minLength", only save an honest person a trip. When the
 * server still refuses a value, its message appears beside the right input.
 *
 * TRADE-OFF: the numbers in those attributes repeat the server's. A larger app shares the schemas
 * themselves, which also brings the validation library into the browser.
 */
export function FormField({ label, hint, error, ...input }: FormFieldProps) {
  const id = useId();
  const problem = findDetail(error, input.name);

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={problem !== undefined}
        aria-describedby={`${id}-help`}
        className="h-10"
        {...input}
      />
      <p
        id={`${id}-help`}
        className={`text-sm ${problem === undefined ? 'text-muted-foreground' : 'text-destructive'}`}
      >
        {problem ?? hint}
      </p>
    </div>
  );
}

function findDetail(error: Error | null, name: string): string | undefined {
  return error instanceof ApiFailure
    ? error.details.find(({ field }) => field === name)?.message
    : undefined;
}
