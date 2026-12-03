"use client";

/** The surveys of a club or district (api/Controllers/SurveysController.cs), shared by both admin dashboards. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiAddLine } from "@remixicon/react";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { AgCard, AgError, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import ErrorAlert from "@/components/ErrorAlert";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { useFormat } from "@/hooks/useFormat";
import { getSurveys } from "@/services/api";
import { STATE_LABEL } from "@/lib/surveys";
import type { Survey, SurveyScope } from "@/types/surveys";

interface Props {
  scope: SurveyScope;
  scopeId: number | null | undefined;
  /** The dashboard's surveys path, e.g. "/club-admin-dashboard/surveys". */
  basePath: string;
}

export default function SurveysList({ scope, scopeId, basePath }: Props) {
  const fmt = useFormat();
  const [surveys, setSurveys] = useState<Survey[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!scopeId) return;
    setSurveys(null);
    setFailed(false);
    getSurveys(scope, scopeId)
      .then(setSurveys)
      .catch((err) => {
        setFailed(true);
        setError(err?.response?.data?.message || "Could not load the surveys.");
      });
  }, [scope, scopeId]);

  if (!scopeId) return <p className="m-0 text-body-regular text-text-secondary">Choose a {scope === "clubs" ? "club" : "district"} first.</p>;

  const audience = scope === "clubs" ? "the club's members (or one sub group)" : "the district's officers (this year's committee and Assistant Governors)";

  const open = surveys?.filter((s) => s.state === "open").length ?? 0;
  const responses = surveys?.reduce((t, s) => t + (s.responseCount ?? 0), 0) ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<HeroChip>{scope === "clubs" ? "Club" : "District"} surveys</HeroChip>}
        title="Surveys and polls"
        lead={<>Ask {audience} a question. They get a notification and answer in the app; results come in as they answer, with charts and a CSV download.</>}
        action={<ButtonLink href={`${basePath}/new`} variant="secondary" leadingIcon={RiAddLine}>New survey</ButtonLink>}
      >
        <HeroTile label="Surveys" value={surveys ? fmt.number(surveys.length) : "–"} sub="All time" />
        <HeroTile label="Open now" value={surveys ? fmt.number(open) : "–"} sub="Taking answers" />
        <HeroTile label="Responses" value={surveys ? fmt.number(responses) : "–"} sub="Across all surveys" />
      </AgHero>

      {failed ? (
        <AgError message="The surveys could not be loaded. Refresh the page to try again." />
      ) : !surveys ? (
        <div aria-busy="true"><TableSkeleton rows={4} /></div>
      ) : surveys.length === 0 ? (
        <AgCard className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0">
            <h2 className="m-0 text-headline-semibold text-text-primary">No surveys yet</h2>
            <p className="m-0 mt-1 max-w-[640px] text-body-regular text-text-secondary">
              Once you start a survey, this page lists each one with its status, when it opens and closes, and how many have answered.
            </p>
          </div>
          <ButtonLink href={`${basePath}/new`} leadingIcon={RiAddLine}>New survey</ButtonLink>
        </AgCard>
      ) : (
        <AgCard>
          <AgSectionHead title="All surveys" hint="Open one for its results and the CSV download" />
          <div className={stackOnMobile}>
            <AgTable label="Surveys">
              <thead>
                <tr>
                  <th className={agTh}>Survey</th>
                  <th className={agTh}>Status</th>
                  <th className={agTh}>Opens</th>
                  <th className={agTh}>Closes</th>
                  <th className={`${agTh} text-end!`}>Responses</th>
                </tr>
              </thead>
              <tbody>
                {surveys.map((s) => (
                  <tr key={s.id}>
                    <td className={agTd}>
                      <Link href={`${basePath}/${s.id}`} className="text-body-semibold text-text-primary underline-offset-2 hover:underline">{s.title}</Link>
                      <p className="m-0 text-caption-1-medium text-text-secondary">
                        {[s.isAnonymous ? "Anonymous" : null, s.subGroupName].filter(Boolean).join(", ")}
                      </p>
                    </td>
                    <td className={agTd}><Chip variant="subtle" color="gray">{STATE_LABEL[s.state]}</Chip></td>
                    <td className={`${agTd} whitespace-nowrap text-text-secondary`}>{fmt.dateTime(s.opensAt)}</td>
                    <td className={`${agTd} whitespace-nowrap text-text-secondary`}>{fmt.dateTime(s.closesAt)}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{fmt.number(s.responseCount)}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          </div>
        </AgCard>
      )}

      <ErrorAlert open={!!error && !failed} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
