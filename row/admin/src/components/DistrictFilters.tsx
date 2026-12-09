"use client";

import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Button } from "@/components/base/buttons/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Search, LayoutGrid, List } from "@/components/icons";

interface DistrictFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  viewMode: "grid" | "table";
  onViewModeChange: (mode: "grid" | "table") => void;
  onSearch?: () => void;
  /** Inside a card that already has the border and padding (Districts page: one card for filters and list). */
  bare?: boolean;
}

const STATUS = [{ id: "all", label: "All statuses" }, { id: "1", label: "Active" }, { id: "0", label: "Inactive" }];

/** One aligned toolbar: search, status, Search, Clear, and the grid/table switch on the right. */
export default function DistrictFilters({
  search, onSearchChange, status, onStatusChange, viewMode, onViewModeChange, onSearch, bare = false,
}: DistrictFiltersProps) {
  const hasFilters = search || status;

  return (
    // Same toolbar as the Clubs tab (AgCard p-4, search grows, filters fixed width, view switch on the right).
    <form
      aria-label="District filters"
      className={bare ? "flex flex-wrap items-end gap-3" : "flex flex-wrap items-end gap-3 rounded-2lg border border-border-button-default bg-background-primary-default p-4"}
      onSubmit={(e) => { e.preventDefault(); onSearch?.(); }}
    >
      <SearchField
        aria-label="Search by district number"
        placeholder="Search by district number"
        value={search}
        onChange={onSearchChange}
        onSubmit={() => onSearch?.()}
        className="min-w-[240px] flex-[1_1_320px]"
      />
      <Select
        aria-label="Status"
        className="w-full sm:w-[160px]"
        selectedKey={status || "all"}
        onSelectionChange={(k) => onStatusChange(k == null || k === "all" ? "" : String(k))}
      >
        {STATUS.map((o) => <SelectItem key={o.id} id={o.id} textValue={o.label}>{o.label}</SelectItem>)}
      </Select>
      <div className="flex items-center gap-2">
        <Button type="submit" leadingIcon={Search}>Search</Button>
        {hasFilters && (
          <Button type="button" variant="ghost" onClick={() => { onSearchChange(""); onStatusChange(""); }}>Clear</Button>
        )}
      </div>
      <SegmentedControl
        aria-label="View"
        className="sm:ml-auto"
        selectedKeys={[viewMode]}
        onSelectionChange={(keys) => { const k = [...keys][0]; if (k === "grid" || k === "table") onViewModeChange(k); }}
      >
        <SegmentedControlItem id="table" aria-label="Table view"><List className="size-4" /></SegmentedControlItem>
        <SegmentedControlItem id="grid" aria-label="Card view"><LayoutGrid className="size-4" /></SegmentedControlItem>
      </SegmentedControl>
    </form>
  );
}
