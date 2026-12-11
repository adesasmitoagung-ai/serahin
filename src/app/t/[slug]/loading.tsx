export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Memuat">
      <div className="h-7 w-48 rounded bg-neutral-200" />
      <div className="grid gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 rounded-lg bg-neutral-200" />)}
      </div>
      <div className="h-40 rounded-lg bg-neutral-200" />
    </div>
  );
}
