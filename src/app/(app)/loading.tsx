export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-5 motion-reduce:animate-none">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-44 rounded-lg bg-line" />
      <div className="h-72 rounded-[20px] bg-line" />
      <div className="grid gap-5 lg:grid-cols-2"><div className="h-64 rounded-[14px] bg-line" /><div className="h-64 rounded-[14px] bg-line" /></div>
    </div>
  );
}
