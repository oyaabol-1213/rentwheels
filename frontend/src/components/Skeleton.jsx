export function SkeletonBlock({ className = "" }) {
  return <div aria-hidden="true" className={`animate-pulse rounded bg-slate-200 ${className}`} />;
}

export function CalendarSkeleton({ label = "Loading calendar" }) {
  return (
    <div role="status" aria-label={label} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <span className="sr-only">{label}</span>
      <div className="mb-5 flex items-center justify-between">
        <SkeletonBlock className="h-5 w-32" />
        <div className="flex gap-2">
          <SkeletonBlock className="h-8 w-8 rounded-lg" />
          <SkeletonBlock className="h-8 w-8 rounded-lg" />
        </div>
      </div>
      <div className="mb-3 grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }, (_, index) => <SkeletonBlock key={index} className="mx-auto h-3 w-6" />)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }, (_, index) => <SkeletonBlock key={index} className="h-8 rounded-lg sm:h-10" />)}
      </div>
    </div>
  );
}
