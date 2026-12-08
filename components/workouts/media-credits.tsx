/** One credit line per distinct media source shown on screen. */
export function MediaCredits({
  attributions,
}: {
  attributions: readonly (string | null)[];
}) {
  const unique = [
    ...new Set(attributions.filter((a): a is string => Boolean(a))),
  ];
  if (unique.length === 0) return null;
  return (
    <p className="text-[10px] text-muted-foreground">
      {unique.map((a) => (
        <span key={a} className="block">
          {a}
        </span>
      ))}
    </p>
  );
}
