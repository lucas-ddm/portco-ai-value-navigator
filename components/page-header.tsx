/** En-tête de page : rubrique, titre, message clé (la conclusion, en une phrase). */
export function PageHeader({
  title,
  kicker,
  subtitle,
  message,
  en,
  children,
}: {
  title: string;
  kicker?: React.ReactNode;
  subtitle?: React.ReactNode;
  message?: React.ReactNode;
  /** Légende en anglais, une phrase. */
  en?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {kicker ? <div className="label-caps mb-1">{kicker}</div> : null}
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-primary">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
          {en ? (
            <p className="mt-1 text-[13px] italic text-subtle" lang="en">
              {en}
            </p>
          ) : null}
        </div>
        {children}
      </div>
      {message ? (
        <div className="panel mt-4 flex gap-3 px-5 py-3.5">
          <span className="mt-0.5 h-auto w-[3px] shrink-0 rounded-full bg-accent" aria-hidden />
          <div>
            <div className="label-caps mb-0.5">En bref</div>
            <p className="max-w-4xl text-[15px] leading-relaxed text-foreground">{message}</p>
          </div>
        </div>
      ) : null}
    </header>
  );
}
