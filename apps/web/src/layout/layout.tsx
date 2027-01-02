import { Link, Outlet } from 'react-router';

/** What every page has around it. The page itself appears at <Outlet />. */
export function Layout() {
  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4">
          <Link to="/" className="text-lg font-semibold text-primary">
            J-Network
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
