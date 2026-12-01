"use client";

// Field rules (show or hide fields) and page rules (skip or jump pages) of the form builder. Events evaluates them.

import { Plus, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  OPERATORS, OPERATOR_LABEL, needsValue, pageCount, type Condition, type FieldRule, type FormSchema, type PageRule,
} from "@/lib/events/forms";

interface Props {
  schema: FormSchema;
  onChange: (s: FormSchema) => void;
}

const answerable = (s: FormSchema) => s.fields.filter((f) => !["section_header", "rich_text", "price"].includes(f.type));
const blankCondition = (s: FormSchema): Condition => ({ fieldId: answerable(s)[0]?.id ?? "", operator: "equals", value: "" });

function Conditions({ schema, value, onChange }: { schema: FormSchema; value: Condition[]; onChange: (c: Condition[]) => void }) {
  const set = (i: number, v: Partial<Condition>) => onChange(value.map((c, j) => (j === i ? { ...c, ...v } : c)));
  return (
    <div className="space-y-2">
      {value.map((c, i) => (
        <div key={i} className="flex flex-wrap gap-2">
          <NativeSelect className="max-w-[200px]" aria-label="Field" value={c.fieldId} onChange={(e) => set(i, { fieldId: e.target.value })}>
            {answerable(schema).map((f) => <option key={f.id} value={f.id}>{f.label || f.id}</option>)}
          </NativeSelect>
          <NativeSelect className="max-w-[180px]" aria-label="Operator" value={c.operator} onChange={(e) => set(i, { operator: e.target.value })}>
            {OPERATORS.map((o) => <option key={o} value={o}>{OPERATOR_LABEL[o]}</option>)}
          </NativeSelect>
          {needsValue(c.operator) && <Input className="max-w-[180px]" aria-label="Value" value={c.value ?? ""} onChange={(e) => set(i, { value: e.target.value })} />}
          <Button size="icon" variant="ghost" aria-label="Remove condition" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onChange([...value, blankCondition(schema)])}><Plus className="h-4 w-4" /> Condition</Button>
    </div>
  );
}

const Match = ({ value, onChange }: { value?: string; onChange: (v: "all" | "any") => void }) => (
  <NativeSelect className="max-w-[220px]" aria-label="Match" value={value ?? "all"} onChange={(e) => onChange(e.target.value as "all" | "any")}>
    <option value="all">When all conditions match</option>
    <option value="any">When any condition matches</option>
  </NativeSelect>
);

export function FieldRulesEditor({ schema, onChange }: Props) {
  const rules = schema.fieldRules;
  const set = (i: number, r: FieldRule) => onChange({ ...schema, fieldRules: rules.map((x, j) => (j === i ? r : x)) });
  return (
    <div className="space-y-3">
      {rules.length === 0 && <p className="text-sm text-muted-foreground">No field rules. Every field is shown.</p>}
      {rules.map((r, i) => (
        <Card key={i}>
          <CardContent className="space-y-3 p-4">
            <div className="flex justify-between gap-2">
              <Match value={r.matchType} onChange={(v) => set(i, { ...r, matchType: v })} />
              <Button size="sm" variant="ghost" onClick={() => onChange({ ...schema, fieldRules: rules.filter((_, j) => j !== i) })}>Remove rule</Button>
            </div>
            <Conditions schema={schema} value={r.conditions} onChange={(c) => set(i, { ...r, conditions: c })} />
            <div className="space-y-2">
              {r.actions.map((a, k) => (
                <div key={k} className="flex flex-wrap gap-2">
                  <NativeSelect className="max-w-[120px]" aria-label="Action" value={a.action}
                    onChange={(e) => set(i, { ...r, actions: r.actions.map((x, j) => (j === k ? { ...x, action: e.target.value as "show" | "hide" } : x)) })}>
                    <option value="show">Show</option>
                    <option value="hide">Hide</option>
                  </NativeSelect>
                  <NativeSelect className="max-w-[220px]" aria-label="Target field" value={a.targetFieldId}
                    onChange={(e) => set(i, { ...r, actions: r.actions.map((x, j) => (j === k ? { ...x, targetFieldId: e.target.value } : x)) })}>
                    {schema.fields.map((f) => <option key={f.id} value={f.id}>{f.label || f.id}</option>)}
                  </NativeSelect>
                  <Button size="icon" variant="ghost" aria-label="Remove action" onClick={() => set(i, { ...r, actions: r.actions.filter((_, j) => j !== k) })}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button size="sm" variant="outline" className="gap-1.5"
                onClick={() => set(i, { ...r, actions: [...r.actions, { action: "show", targetFieldId: schema.fields[0]?.id ?? "" }] })}>
                <Plus className="h-4 w-4" /> Action
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
      <Button variant="outline" className="gap-1.5" disabled={answerable(schema).length === 0}
        onClick={() => onChange({ ...schema, fieldRules: [...rules, { matchType: "all", conditions: [blankCondition(schema)], actions: [{ action: "show", targetFieldId: schema.fields[0]?.id ?? "" }] }] })}>
        <Plus className="h-4 w-4" /> Field rule
      </Button>
    </div>
  );
}

export function PageRulesEditor({ schema, onChange }: Props) {
  const rules = schema.pageRules;
  const pages = Array.from({ length: pageCount(schema) }, (_, i) => i + 1);
  const set = (i: number, r: PageRule) => onChange({ ...schema, pageRules: rules.map((x, j) => (j === i ? r : x)) });
  if (pages.length < 2) return <p className="text-sm text-muted-foreground">Add a page break to split the form into pages; then pages can be skipped by answers.</p>;
  return (
    <div className="space-y-3">
      {rules.map((r, i) => (
        <Card key={i}>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">After page</span>
              <NativeSelect className="max-w-[90px]" aria-label="Source page" value={r.sourcePage} onChange={(e) => set(i, { ...r, sourcePage: Number(e.target.value) })}>
                {pages.map((p) => <option key={p} value={p}>{p}</option>)}
              </NativeSelect>
              <NativeSelect className="max-w-[150px]" aria-label="Action" value={r.action} onChange={(e) => set(i, { ...r, action: e.target.value as PageRule["action"] })}>
                <option value="jump_to">go to page</option>
                <option value="skip_to">skip past page</option>
              </NativeSelect>
              <NativeSelect className="max-w-[90px]" aria-label="Target page" value={r.targetPage} onChange={(e) => set(i, { ...r, targetPage: Number(e.target.value) })}>
                {pages.map((p) => <option key={p} value={p}>{p}</option>)}
              </NativeSelect>
              <Match value={r.matchType} onChange={(v) => set(i, { ...r, matchType: v })} />
              <Button size="sm" variant="ghost" onClick={() => onChange({ ...schema, pageRules: rules.filter((_, j) => j !== i) })}>Remove rule</Button>
            </div>
            <Conditions schema={schema} value={r.conditions} onChange={(c) => set(i, { ...r, conditions: c })} />
          </CardContent>
        </Card>
      ))}
      <Button variant="outline" className="gap-1.5"
        onClick={() => onChange({ ...schema, pageRules: [...rules, { sourcePage: 1, matchType: "all", conditions: [blankCondition(schema)], action: "jump_to", targetPage: pages[pages.length - 1] }] })}>
        <Plus className="h-4 w-4" /> Page rule
      </Button>
    </div>
  );
}
