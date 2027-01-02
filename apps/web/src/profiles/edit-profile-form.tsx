import type { Profile } from '@j-network/api';

import { FailureMessage } from '@/components/failure-message';
import { FormField } from '@/components/form-field';
import { readForm } from '@/components/read-form';
import { Button } from '@/components/ui/button';

import { useEditProfile } from './profile-queries';

export function EditProfileForm({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const edit = useEditProfile(profile.id);

  return (
    <form
      className="max-w-sm space-y-4"
      onSubmit={(event) => edit.mutate({ name: readForm(event)('name') }, { onSuccess: onClose })}
    >
      <FailureMessage error={edit.error} />
      <FormField
        name="name"
        label="Name"
        defaultValue={profile.name}
        autoComplete="name"
        required
        maxLength={100}
        error={edit.error}
      />
      <div className="flex gap-2">
        <Button type="submit" disabled={edit.isPending}>
          Save
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
