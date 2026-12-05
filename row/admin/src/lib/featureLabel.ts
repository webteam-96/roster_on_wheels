/**
 * Feature labels (api FeatureGate) carry a name and what the feature covers in one string:
 * "Grants (district grant cycles and club applications)", "Service hours: member hours, officer approval".
 * The Features page shows them as a bold name and a description line.
 */
export function splitLabel(label: string): { name: string; detail: string | null } {
  const colon = label.indexOf(": ");
  if (colon > 0) return { name: label.slice(0, colon), detail: label.slice(colon + 2) };
  const paren = /^(.*?)\s*\((.+)\)$/.exec(label);
  if (paren) return { name: paren[1], detail: paren[2] };
  return { name: label, detail: null };
}
