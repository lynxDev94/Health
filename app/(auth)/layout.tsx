export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main
      data-accent="ember"
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-6 pt-15 pb-[calc(2.5rem+env(safe-area-inset-bottom))]"
    >
      {children}
    </main>
  );
}
