/** Above a Save button that is disabled while required fields are empty: says which ones. Pass `!value && "Label"` per field. */
export default function RequiredNote({ missing }: { missing: (string | false | null | undefined)[] }) {
  const names = missing.filter(Boolean);
  if (names.length === 0) return null;
  return <p className="text-xs text-destructive text-right">Required: {names.join(", ")}</p>;
}
