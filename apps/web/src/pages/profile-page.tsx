import type { Profile } from '@j-network/api';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';

import { useAccount } from '@/account/session';
import { ApiFailure } from '@/api/call-api';
import { FailureMessage } from '@/components/failure-message';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EditProfileForm } from '@/profiles/edit-profile-form';
import { profileQuery } from '@/profiles/profile-queries';

import { NotFoundPage } from './not-found-page';

export function ProfilePage() {
  const { id = '' } = useParams();
  const { data: profile, error } = useQuery(profileQuery(id));

  if (profile) {
    // With "key", a half-finished edit doesn't stay open when someone moves on to another profile.
    return <ProfileCard key={profile.id} profile={profile} />;
  }
  // 404: nobody has this ID. 400: it is not even an ID.
  if (error instanceof ApiFailure && [400, 404].includes(error.status)) {
    return <NotFoundPage />;
  }
  return <FailureMessage error={error} />;
}

function ProfileCard({ profile }: { profile: Profile }) {
  const isMine = useAccount()?.id === profile.id;
  const [firstLetter] = new Intl.Segmenter().segment(profile.name);
  const [isEditing, setIsEditing] = useState(false);

  return (
    <Card className="[--card-spacing:--spacing(6)]">
      <title>{`${profile.name} · J-Network`}</title>
      <CardContent className="space-y-6">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-16 shrink-0 place-items-center rounded-full bg-primary text-2xl font-semibold text-primary-foreground"
          >
            {firstLetter?.segment.toUpperCase()}
          </span>
          <h1 className="min-w-0 flex-1 text-2xl font-semibold wrap-break-word">{profile.name}</h1>
          {/* Only a convenience. The server refuses to change the profile of someone else. */}
          {isMine && !isEditing && (
            <Button variant="outline" onClick={() => setIsEditing(true)}>
              Edit profile
            </Button>
          )}
        </div>
        {isEditing && <EditProfileForm profile={profile} onClose={() => setIsEditing(false)} />}
      </CardContent>
    </Card>
  );
}
