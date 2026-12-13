/** Shown while a Pusat Kendali page loads its numbers; the sidebar stays in place. */
export default function Loading() {
  const bar = "animate-pulse rounded-lg bg-[#E9ECEA]";
  return (
    <div aria-busy="true" aria-label="Memuat" className="space-y-6">
      <div className={`${bar} h-9 w-64`} />
      <div className={`${bar} h-4 w-96 max-w-full`} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`${bar} h-28 rounded-2xl`} />)}
      </div>
      <div className={`${bar} h-64 rounded-2xl`} />
    </div>
  );
}
