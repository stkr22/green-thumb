// Pulsing placeholder for a page whose data isn't there yet. Pages render with
// their data already loaded (route loaders await it), so this only appears on
// the very first load and while a Suspense boundary waits.

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-line motion-reduce:animate-none ${className}`} />;
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="mx-auto flex max-w-5xl flex-col gap-6">
      <Skeleton className="h-10 w-56" />
      <div className="card flex flex-col gap-3 p-5">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}
