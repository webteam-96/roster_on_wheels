import { redirect } from "next/navigation";

// The v1 form (no photo crop step) is retired: the edit page is v2.
export default async function DistrictProjectEditV1({ params, searchParams }: {
  params: Promise<{ id: string; projectId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, projectId } = await params;
  const qs = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (v == null ? [] : [[k, String(v)]]))).toString();
  redirect(`/districts/${id}/projects/v2/${projectId}/edit${qs ? `?${qs}` : ""}`);
}
