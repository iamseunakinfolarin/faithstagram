export function ComingSoon({ title }: { title: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-stone-900">{title}</h1>
      <div className="mt-6 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-stone-500">
        This screen arrives in a later phase. Channels is ready now.
      </div>
    </div>
  );
}
