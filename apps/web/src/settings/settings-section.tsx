import type { ReactNode } from 'react';

import { Card, CardContent } from '@/components/ui/card';

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="[--card-spacing:--spacing(6)]">
      <CardContent className="max-w-md space-y-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}
