// Phones: the full-height screen from designs 11a/11b. Wide screens (md+): the same
// content as a centred card, so it doesn't stretch into a tall strip on a desktop.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div
      data-accent="ember"
      className="min-h-dvh md:flex md:items-center md:justify-center md:p-8"
    >
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-6 pt-[max(3.75rem,env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))] md:min-h-[640px] md:w-full md:max-w-[420px] md:rounded-card md:border md:border-border md:bg-surface md:px-10 md:py-12">
        {children}
      </main>
    </div>
  );
}
