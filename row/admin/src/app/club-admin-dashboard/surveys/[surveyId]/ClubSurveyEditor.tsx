"use client";

/**
 * Club admin view of one survey ("new" starts one) in the AG look. A UI fork of components/surveys/SurveyEditor (still
 * used by district admin): same API calls, confirms, validation and states; only the layout and controls differ.
 */

import { confirmDialog } from "@/lib/confirm";
import { useEffect, useState } from "react";
import { useRouter } from "@/lib/curtainRouter";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  RiAddLine, RiArrowDownLine, RiArrowLeftLine, RiArrowUpLine, RiDeleteBinLine, RiDownloadLine, RiLockLine, RiSave3Line, RiSendPlaneLine,
} from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AG, AgCard, AgKpi, AgPill, AgProgress, AgSectionHead, type AgTone } from "@/components/ag/AgUi";
import ErrorAlert from "@/components/ErrorAlert";
import { useFormat } from "@/hooks/useFormat";
import {
  closeSurvey, createSurvey, deleteSurvey, downloadSurveyCsv, getSurvey, getSurveyResults, getSurveySubGroups,
  publishSurvey, updateSurvey,
} from "@/services/api";
import { emptyQuestion, isChoice, STATE_LABEL, toBody, toForm, TYPE_LABEL, type QuestionRow, type SurveyForm } from "@/lib/surveys";
import type { QuestionType, Survey, SurveyQuestionResult, SurveyResults, SurveyState, SurveySubGroup } from "@/types/surveys";
import { FieldInput, FieldSelect, FieldTextArea } from "../../volunteers/boardFields";

const AXIS = { fontSize: 11, fill: AG.muted };
const STATE_TONE: Record<SurveyState, AgTone> = { draft: "neutral", scheduled: "info", open: "good", closed: "warn" };
const message = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

function QuestionChart({ q }: { q: SurveyQuestionResult }) {
  const fmt = useFormat();
  if (q.type === "text") {
    return q.textAnswers.length === 0 ? (
      <p className="m-0 text-body-regular text-text-secondary">No written answers yet.</p>
    ) : (
      <ul className="m-0 flex max-h-72 list-none flex-col gap-2 overflow-y-auto p-0">
        {q.textAnswers.map((t, i) => (
          <li key={i} className="border-b border-separator-border pb-2 last:border-0">
            <p className="m-0 whitespace-pre-wrap text-body-regular">{t.text}</p>
            {t.name && <p className="m-0 text-caption-1-regular text-text-secondary">{t.name}</p>}
          </li>
        ))}
      </ul>
    );
  }
  const data = q.options.map((o) => ({ label: o.label, count: o.count, percent: o.percent }));
  return (
    <div className="flex flex-col gap-3">
      {q.type === "rating" && (
        <p className="m-0 text-body-regular">Average rating: <span className="text-body-semibold tabular-nums">{q.ratingAverage == null ? "none yet" : fmt.number(q.ratingAverage)}</span> of 5</p>
      )}
      <div style={{ height: Math.max(120, data.length * 36) }} role="img" aria-label={`Answers to ${q.text}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
            <XAxis type="number" allowDecimals={false} tick={AXIS} stroke={AG.line} />
            <YAxis type="category" dataKey="label" width={140} tick={AXIS} stroke={AG.line} />
            <Tooltip formatter={(v, _n, item) => [`${v} (${(item?.payload as { percent: number }).percent}%)`, "Answers"]} />
            <Bar dataKey="count" fill={AG.blue} radius={[0, 4, 4, 0]} barSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function ClubSurveyEditor({ scopeId, param, basePath }: { scopeId: number | null | undefined; param: string; basePath: string }) {
  const scope = "clubs" as const;
  const fmt = useFormat();
  const router = useRouter();
  const isNew = param === "new";
  const id = isNew ? 0 : Number(param);
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [form, setForm] = useState<SurveyForm | null>(isNew ? toForm(null) : null);
  const [results, setResults] = useState<SurveyResults | null>(null);
  const [subGroups, setSubGroups] = useState<SurveySubGroup[]>([]);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const show = (s: Survey) => {
    setSurvey(s);
    setForm(toForm(s));
    if (s.state !== "draft" && scopeId) getSurveyResults(scope, scopeId, s.id).then(setResults).catch(() => setError("Could not load the results."));
  };

  useEffect(() => {
    if (!scopeId) return;
    getSurveySubGroups(scopeId).then(setSubGroups).catch(() => setSubGroups([]));
  }, [scopeId]);

  useEffect(() => {
    if (!scopeId || isNew) return;
    setSurvey(null);
    getSurvey(scope, scopeId, id).then(show).catch(() => setMissing(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeId, id, isNew]);

  if (!scopeId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  if (missing) {
    return (
      <AgCard>
        <p className="m-0 text-headline-semibold text-text-primary">This survey was not found</p>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">It may have been deleted.</p>
        <div className="mt-4"><ButtonLink variant="secondary" leadingIcon={RiArrowLeftLine} href={basePath}>Back to the surveys</ButtonLink></div>
      </AgCard>
    );
  }
  if (!form) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-10 w-64 rounded-lg" />
        <Skeleton className="h-64 w-full rounded-2lg" />
        <Skeleton className="h-40 w-full rounded-2lg" />
      </div>
    );
  }

  const draft = isNew || survey?.state === "draft";
  const set = (patch: Partial<SurveyForm>) => setForm({ ...form, ...patch });
  const setQ = (i: number, patch: Partial<QuestionRow>) => set({ questions: form.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });
  const moveQ = (i: number, by: number) => {
    const qs = [...form.questions];
    const [q] = qs.splice(i, 1);
    qs.splice(i + by, 0, q);
    set({ questions: qs });
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await work();
    } catch (err) {
      setError(message(err, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      if (isNew) {
        const { id: newId } = await createSurvey(scope, scopeId, toBody(form));
        router.replace(`${basePath}/${newId}`);
        return;
      }
      show(await updateSurvey(scope, scopeId, id, toBody(form)));
      setNotice("Saved.");
    });

  const publish = () =>
    run(async () => {
      if (!(await confirmDialog({ message: "Publish this survey? Its questions can no longer change, and the audience is notified when it opens." }))) return;
      show(await updateSurvey(scope, scopeId, id, toBody(form)));
      show(await publishSurvey(scope, scopeId, id));
      setNotice("Published.");
    });

  const close = () =>
    run(async () => {
      if (!(await confirmDialog({ message: "Close this survey now? Members can no longer answer." }))) return;
      show(await closeSurvey(scope, scopeId, id));
      setNotice("Closed.");
    });

  const remove = () =>
    run(async () => {
      if (!(await confirmDialog({ message: "Delete this survey and all its answers? This cannot be undone.", destructive: true }))) return;
      await deleteSurvey(scope, scopeId, id);
      router.replace(basePath);
    });

  const download = () =>
    run(async () => {
      const blob = await downloadSurveyCsv(scope, scopeId, id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `survey-${id}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <ButtonLink variant="secondary" iconOnly leadingIcon={RiArrowLeftLine} href={basePath} aria-label="All surveys" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="m-0 text-title-2-semibold text-text-primary">{isNew ? "New survey" : survey?.title}</h1>
              {survey && <AgPill tone={STATE_TONE[survey.state]}>{STATE_LABEL[survey.state]}</AgPill>}
            </div>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">
              {survey
                ? `Opens ${fmt.dateTime(survey.opensAt)}, closes ${fmt.dateTime(survey.closesAt)}.${survey.audienceCount != null ? ` Audience: ${fmt.number(survey.audienceCount)} people.` : ""}`
                : "Set the questions and the dates. It stays a draft until you publish it."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {survey && (
            <Button variant="secondary" leadingIcon={RiDeleteBinLine} onClick={remove} disabled={busy}>Delete</Button>
          )}
          {survey && survey.state !== "draft" && (
            <Button variant="secondary" leadingIcon={RiDownloadLine} onClick={download} disabled={busy}>Download CSV</Button>
          )}
          {(survey?.state === "open" || survey?.state === "scheduled") && (
            <Button variant="secondary" leadingIcon={RiLockLine} onClick={close} disabled={busy}>Close now</Button>
          )}
          {survey?.state === "draft" && (
            <Button leadingIcon={RiSendPlaneLine} onClick={publish} disabled={busy}>Publish</Button>
          )}
        </div>
      </header>

      {notice && <p className="m-0 text-body-medium text-text-secondary" role="status">{notice}</p>}

      {survey && survey.state !== "draft" && (
        <AgCard>
          <AgSectionHead title="Results" hint={results?.isAnonymous ? "Anonymous: names are never shown." : "Answers so far"} />
          {!results ? (
            <div aria-busy="true"><Skeleton className="h-40 w-full rounded-lg" /></div>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-12">
                <div className="sm:col-span-3"><AgKpi label="Answered" value={fmt.number(results.responseCount)} sub={`of ${fmt.number(results.audienceCount)} asked`} /></div>
                <div className="sm:col-span-9">
                  <AgProgress value={results.responseRate} label={`${results.responseRate}% answered`} />
                  <p className="m-0 mt-1.5 text-caption-1-regular text-text-secondary tabular-nums">{results.responseRate}% response rate</p>
                </div>
              </div>
              {results.responseCount === 0 ? (
                <div className="rounded-lg bg-background-secondary-default p-6">
                  <p className="m-0 text-body-semibold text-text-primary">No answers yet</p>
                  <p className="m-0 mt-1 text-body-regular text-text-secondary">Answers appear here per question as members reply in the app.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {results.questions.map((q) => (
                    <div key={q.questionId} className="flex flex-col gap-3 rounded-lg border border-separator-border p-4">
                      <div>
                        <p className="m-0 text-body-semibold text-text-primary">{q.text}</p>
                        <p className="m-0 text-caption-1-regular text-text-secondary">{TYPE_LABEL[q.type]}, {fmt.number(q.answered)} answered</p>
                      </div>
                      <QuestionChart q={q} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </AgCard>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-5">
          <AgSectionHead title="Survey details" hint="What members see first, and when they can answer" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Title" className="sm:col-span-2" value={form.title} maxLength={200} onChange={(v) => set({ title: v })} />
            <FieldTextArea label="Introduction (optional)" className="sm:col-span-2" value={form.description} maxLength={2000} rows={3} onChange={(v) => set({ description: v })} />
            <FieldInput label="Opens (your time)" type="datetime-local" value={form.opensAt} isDisabled={!draft} onChange={(v) => set({ opensAt: v })} />
            <FieldInput label="Closes (your time)" type="datetime-local" value={form.closesAt} isDisabled={survey?.state === "closed"} onChange={(v) => set({ closesAt: v })} />
            <FieldSelect label="Who is asked" className="sm:col-span-2" value={form.subGroupId} isDisabled={!draft} onChange={(v) => set({ subGroupId: v })}
              options={[{ value: "", label: "All active members" }, ...subGroups.map((g) => ({ value: String(g.id), label: g.name }))]} />
            <div className="flex flex-col gap-3 border-t border-separator-border pt-4 sm:col-span-2">
              <Checkbox isSelected={form.isAnonymous} isDisabled={!draft} onChange={(v) => set({ isAnonymous: v })}>
                Anonymous: no one, admins included, sees who answered what
              </Checkbox>
              <Checkbox isSelected={form.showResults} onChange={(v) => set({ showResults: v })}>
                Members see the results after they answer
              </Checkbox>
            </div>
          </div>
        </AgCard>

        <AgCard className="lg:col-span-7">
          <AgSectionHead title="Questions" hint={draft ? `${form.questions.length} of up to 50` : "The questions are fixed once a survey is published."}
            action={draft && (
              <Button variant="secondary" size="small" leadingIcon={RiAddLine} disabled={form.questions.length >= 50}
                onClick={() => set({ questions: [...form.questions, emptyQuestion()] })}>Add a question</Button>
            )} />
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {form.questions.map((q, i) => (
              <li key={i} className="flex gap-3 rounded-lg border border-separator-border p-4">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-secondary-default text-caption-1-medium tabular-nums text-text-secondary" aria-hidden>{i + 1}</span>
                <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-12">
                  <Input label={`Question ${i + 1}`} className="sm:col-span-8" value={q.text} maxLength={500} isDisabled={!draft} onChange={(v) => setQ(i, { text: v })} />
                  <FieldSelect label="Answer type" className="sm:col-span-4" value={q.type} isDisabled={!draft} onChange={(v) => setQ(i, { type: v as QuestionType })}
                    options={(Object.keys(TYPE_LABEL) as QuestionType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))} />
                  {isChoice(q.type) && (
                    <FieldTextArea label="Options, one per line (2 to 20)" className="sm:col-span-12" rows={4} value={q.options} isDisabled={!draft} onChange={(v) => setQ(i, { options: v })} />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-12">
                    <Checkbox isSelected={q.required} isDisabled={!draft} onChange={(v) => setQ(i, { required: v })}>Needs an answer</Checkbox>
                    {draft && (
                      <div className="flex gap-1">
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiArrowUpLine} aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => moveQ(i, -1)} />
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiArrowDownLine} aria-label={`Move question ${i + 1} down`} disabled={i === form.questions.length - 1} onClick={() => moveQ(i, 1)} />
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove question ${i + 1}`} disabled={form.questions.length === 1}
                          onClick={() => set({ questions: form.questions.filter((_, j) => j !== i) })} />
                      </div>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {survey?.state !== "closed" && (
            <div className="mt-4 flex justify-end border-t border-separator-border pt-4">
              <Button leadingIcon={RiSave3Line} onClick={save} disabled={busy}>{isNew ? "Save draft" : "Save changes"}</Button>
            </div>
          )}
        </AgCard>
      </div>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
