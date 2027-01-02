import type { ReactNode } from 'react';

import { Card, CardContent } from '@/components/ui/card';

interface PageCardProps {
  title: string;
  children: ReactNode;
  /** Small text under the card, for example a link to another page. */
  footer?: ReactNode;
}

/** A page with one narrow card in the middle, such as the login page. */
export function PageCard({ title, children, footer }: PageCardProps) {
  return (
    <div className="mx-auto max-w-sm space-y-4">
      <title>{`${title} · J-Network`}</title>
      <Card className="[--card-spacing:--spacing(6)]">
        <CardContent className="space-y-5">
          <h1 className="text-xl font-semibold">{title}</h1>
          {children}
        </CardContent>
      </Card>
      {footer && <p className="text-center text-sm text-muted-foreground">{footer}</p>}
    </div>
  );
}
