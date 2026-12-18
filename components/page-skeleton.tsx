export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Chargement">
      <div className="h-8 w-2/3 rounded-lg bg-muted" />
      <div className="h-4 w-1/3 rounded bg-muted" />
      <div className="h-40 rounded-2xl bg-muted" />
      <div className="h-24 rounded-2xl bg-muted" />
    </div>
  );
}
