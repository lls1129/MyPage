/** The top of a page: where one is, its name, a line or two, and a drawing. */
export function PageHeader({
  label,
  title,
  intro,
  drawing,
  children,
}: {
  label: React.ReactNode;
  title: React.ReactNode;
  intro?: React.ReactNode;
  drawing?: React.ReactNode;
  /** Buttons and the like, below the text. */
  children?: React.ReactNode;
}) {
  return (
    // On a phone the drawing stands beside the title, elsewhere beside it all.
    <header className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 sm:grid-rows-[auto_1fr] sm:gap-x-10">
      <div>
        <p className="label text-lavender-600 mb-2">{label}</p>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">{title}</h1>
      </div>
      {drawing ? <div className="-my-1 w-[88px] self-center sm:row-span-2 sm:w-[168px] lg:mr-6 lg:w-[184px]">{drawing}</div> : null}
      <div className="col-span-2 sm:col-span-1">
        {intro ? <p className="text-ink/80 text-sm mt-3 max-w-prose">{intro}</p> : null}
        {children}
      </div>
    </header>
  );
}
