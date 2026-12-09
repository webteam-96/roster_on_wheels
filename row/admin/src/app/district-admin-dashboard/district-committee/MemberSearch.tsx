"use client";

// Member search used inside the district committee Add / Edit member dialogs (group add, group detail, sub group add,
// sub group detail). Presentational only: each page keeps its debounced search, select and clear handlers.
import { RiCloseLine } from "@remixicon/react";
import { getPhotoUrl } from "@/services/api";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";

const ini = (n?: string) => (n ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

interface Result { memberId: number; name?: string; mobile?: string; email?: string; clubName?: string; profilePhoto?: string }

export function MemberSearch({ value, onChange, results, loading, show, onFocus, onSelect, selectedName, selectedPhoto, onClear }: {
  value: string;
  onChange: (v: string) => void;
  results: Result[];
  loading: boolean;
  show: boolean;
  onFocus: () => void;
  onSelect: (r: Result) => void;
  /** Set when a district member is picked; shows the picked row with Clear. */
  selectedName?: string | null;
  selectedPhoto?: string | null;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <SearchField label="Search member" placeholder="Search by name, mobile or email" value={value} onChange={onChange}
        isLoading={loading} hint="Type at least 2 letters. Nobody found? Fill the fields below to add a non-member." onFocus={onFocus} />
      {show && results.length > 0 && (
        <ul className="m-0 max-h-56 list-none overflow-y-auto rounded-2lg border border-separator-border p-0" aria-label="Matching members">
          {results.map((r, i) => (
            <li key={`${r.memberId}-${r.clubName ?? ""}-${i}`} className="border-t border-separator-border first:border-t-0">
              <button type="button" onClick={() => onSelect(r)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-start hover:bg-background-secondary-default focus-visible:bg-background-secondary-default focus-visible:outline-none">
                <Avatar size="sm" src={r.profilePhoto ? getPhotoUrl(r.profilePhoto) : undefined} initials={ini(r.name)} alt="" />
                <span className="min-w-0">
                  <span className="block truncate text-body-medium text-text-primary">{r.name}</span>
                  <span className="block truncate text-caption-1-regular text-text-secondary">{[r.mobile, r.email, r.clubName].filter(Boolean).join(" | ") || "-"}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {show && value.length >= 2 && results.length === 0 && !loading && (
        <p className="m-0 rounded-2lg bg-background-secondary-default px-3 py-2 text-body-regular text-text-secondary">
          No members found. Fill in the details below to add a non-member.
        </p>
      )}
      {selectedName && (
        <div className="flex items-center gap-2.5 rounded-2lg border border-separator-border px-3 py-2">
          <Avatar size="sm" src={selectedPhoto ? getPhotoUrl(selectedPhoto) : undefined} initials={ini(selectedName)} alt="" />
          <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{selectedName}</span>
          <Chip variant="subtle" color="lime">Member selected</Chip>
          <Button size="small" variant="secondary" leadingIcon={RiCloseLine} onClick={onClear}>Clear</Button>
        </div>
      )}
    </div>
  );
}
