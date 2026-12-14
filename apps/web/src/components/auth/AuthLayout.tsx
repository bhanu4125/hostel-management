import type { ReactNode } from "react";

/** Centered editorial card shell shared by the auth pages. */
export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <p className="text-center font-serif text-sm font-bold uppercase tracking-widest text-ink-muted">
        The Hostel Office
      </p>
      <section className="mt-6 rounded-md border border-hairline bg-surface-secondary/60 px-6 py-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{description}</p>
        <div className="mt-6">{children}</div>
      </section>
      <footer className="mt-6 border-t border-hairline pt-4 text-center text-xs text-ink-muted">
        Secure sign-in · Tokens refresh automatically
      </footer>
    </main>
  );
}
