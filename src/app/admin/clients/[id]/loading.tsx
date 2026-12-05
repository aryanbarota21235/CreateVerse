/* Shown under the client header while a tab loads, so switching tabs feels immediate. */
export default function Loading() {
  const bar = "animate-pulse rounded-[20px] bg-[#102A43]/[0.06]";
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      <div className={`${bar} h-20`} />
      <div className={`${bar} h-64`} />
    </div>
  );
}
