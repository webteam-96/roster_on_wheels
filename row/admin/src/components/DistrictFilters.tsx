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
}

const STATUS = [{ id: "all", label: "All statuses" }, { id: "1", label: "Active" }, { id: "0", label: "Inactive" }];

/** One aligned toolbar: search, status, Search, Clear, and the grid/table switch on the right. */
export default function DistrictFilters({
  search, onSearchChange, status, onStatusChange, viewMode, onViewModeChange, onSearch,
}: DistrictFiltersProps) {
  const hasFilters = search || status;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3">
      <SearchField
        aria-label="Search by district number"
        placeholder="Search by district number"
        value={search}
        onChange={onSearchChange}
        onSubmit={() => onSearch?.()}
        className="min-w-[200px] flex-1 sm:max-w-[360px]"
      />
      <Select
        aria-label="Status"
        className="w-[160px]"
        selectedKey={status || "all"}
        onSelectionChange={(k) => onStatusChange(k == null || k === "all" ? "" : String(k))}
      >
        {STATUS.map((o) => <SelectItem key={o.id} id={o.id} textValue={o.label}>{o.label}</SelectItem>)}
      </Select>
      <Button size="medium" leadingIcon={Search} onClick={onSearch}>Search</Button>
      {hasFilters && (
        <Button variant="ghost" onClick={() => { onSearchChange(""); onStatusChange(""); }}>Clear</Button>
      )}
      <SegmentedControl
        aria-label="View"
        className="ms-auto"
        selectedKeys={[viewMode]}
        onSelectionChange={(keys) => { const k = [...keys][0]; if (k === "grid" || k === "table") onViewModeChange(k); }}
      >
        <SegmentedControlItem id="grid" aria-label="Grid view"><LayoutGrid className="size-4" /></SegmentedControlItem>
        <SegmentedControlItem id="table" aria-label="Table view"><List className="size-4" /></SegmentedControlItem>
      </SegmentedControl>
    </div>
  );
}
