"use client";

import { useState, useCallback, useEffect } from "react";
import {
  getEventTshirtSizes, createEventTshirtSize, updateEventTshirtSize, deleteEventTshirtSize,
  getEventFoodPreferences, createEventFoodPreference, updateEventFoodPreference, deleteEventFoodPreference,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { confirmDialog } from "@/lib/confirm";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import HeroTabs from "@/components/ag/HeroTabs";
import { PAYMENTS_DUES_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RowMenu } from "@/app/club-admin-dashboard/communication/commsUi";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiAddLine, RiPencilLine } from "@remixicon/react";

interface MasterItem {
  id: number;
  sizeName?: string;
  foodType?: string;
  sortOrder: number;
  isActive: boolean;
}

export default function EventMastersPage() {
  const { isSuperAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState("tshirt");

  // T-shirt state
  const [tshirtItems, setTshirtItems] = useState<MasterItem[]>([]);
  const [tshirtLoading, setTshirtLoading] = useState(true);
  const [tshirtSearch, setTshirtSearch] = useState("");

  // Food state
  const [foodItems, setFoodItems] = useState<MasterItem[]>([]);
  const [foodLoading, setFoodLoading] = useState(true);
  const [foodSearch, setFoodSearch] = useState("");

  // Common
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MasterItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formSort, setFormSort] = useState(0);
  const [formSaving, setFormSaving] = useState(false);

  const fetchTshirts = useCallback(async () => {
    try {
      setTshirtLoading(true);
      const data = await getEventTshirtSizes();
      setTshirtItems(data);
    } catch { setErrorMessage("Failed to load t-shirt sizes"); }
    finally { setTshirtLoading(false); }
  }, []);

  const fetchFoods = useCallback(async () => {
    try {
      setFoodLoading(true);
      const data = await getEventFoodPreferences();
      setFoodItems(data);
    } catch { setErrorMessage("Failed to load food preferences"); }
    finally { setFoodLoading(false); }
  }, []);

  useEffect(() => { fetchTshirts(); fetchFoods(); }, [fetchTshirts, fetchFoods]);

  const openAdd = () => {
    setEditingItem(null);
    setFormName("");
    setFormSort(0);
    setFormOpen(true);
  };

  const openEdit = (item: MasterItem) => {
    setEditingItem(item);
    setFormName(item.sizeName || item.foodType || "");
    setFormSort(item.sortOrder);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) return;
    setFormSaving(true);
    try {
      if (activeTab === "tshirt") {
        if (editingItem) {
          await updateEventTshirtSize(editingItem.id, { sizeName: formName, sortOrder: formSort });
          setSuccessMessage("T-shirt size updated.");
        } else {
          await createEventTshirtSize({ sizeName: formName, sortOrder: formSort });
          setSuccessMessage("T-shirt size created.");
        }
        fetchTshirts();
      } else {
        if (editingItem) {
          await updateEventFoodPreference(editingItem.id, { foodType: formName, sortOrder: formSort });
          setSuccessMessage("Food preference updated.");
        } else {
          await createEventFoodPreference({ foodType: formName, sortOrder: formSort });
          setSuccessMessage("Food preference created.");
        }
        fetchFoods();
      }
      setFormOpen(false);
    } catch { setErrorMessage("Failed to save."); }
    finally { setFormSaving(false); }
  };

  const handleDelete = async (item: MasterItem) => {
    const ok = await confirmDialog({ title: "Deactivate item", message: `Deactivate "${item.sizeName || item.foodType}"? It is no longer offered; records that already use it keep it.`, confirmLabel: "Deactivate", destructive: true });
    if (!ok) return;
    try {
      if (activeTab === "tshirt") {
        await deleteEventTshirtSize(item.id);
        setSuccessMessage("T-shirt size deactivated: it is no longer offered, and members who already chose it keep it.");
        fetchTshirts();
      } else {
        await deleteEventFoodPreference(item.id);
        setSuccessMessage("Food preference deactivated: it is no longer offered.");
        fetchFoods();
      }
    } catch { setErrorMessage("Failed to delete."); }
  };

  if (!isSuperAdmin) {
    return (<ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3><p className="mt-2 text-text-secondary">Only SuperAdmin can access this page.</p></div></ProtectedRoute>);
  }

  const isTshirt = activeTab === "tshirt";
  const nameKey = isTshirt ? "sizeName" : "foodType";
  const items = isTshirt ? tshirtItems : foodItems;
  const loading = isTshirt ? tshirtLoading : foodLoading;
  const search = isTshirt ? tshirtSearch : foodSearch;
  const filtered = items.filter((i) => (i[nameKey] || "").toLowerCase().includes(search.toLowerCase()));
  const noun = isTshirt ? "T-shirt size" : "Food preference";
  const activeCount = (list: MasterItem[]) => list.filter((i) => i.isActive).length;

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={PAYMENTS_DUES_TABS} label="Payments and dues" />}
          swapKey="shirt-food"
          title="Shirt & Food Preference Master"
          lead="The t-shirt sizes and food preferences offered on event registration forms."
          action={<div className="flex gap-2">
            <BButton size="small" leadingIcon={RiAddLine} onClick={openAdd}>Add {noun.toLowerCase()}</BButton>
          </div>}
        >
          <HeroTile label="T-shirt sizes" value={tshirtLoading ? "–" : fmtInt(tshirtItems.length)} sub={tshirtLoading ? undefined : `${fmtInt(activeCount(tshirtItems))} active`} />
          <HeroTile label="Food preferences" value={foodLoading ? "–" : fmtInt(foodItems.length)} sub={foodLoading ? undefined : `${fmtInt(activeCount(foodItems))} active`} />
        </AgHero>

        <AgCard>
          <AgSectionHead title={isTshirt ? "T-shirt sizes" : "Food preferences"} action={
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-full sm:w-72">
                <SearchField aria-label={`Search ${noun.toLowerCase()}s`} placeholder={`Search ${noun.toLowerCase()}s`} value={search} onChange={isTshirt ? setTshirtSearch : setFoodSearch} />
              </div>
              <SegmentedControl aria-label="Master list" selectedKeys={[activeTab]} onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) setActiveTab(String(k)); }}>
                <SegmentedControlItem id="tshirt">T-shirt Sizes</SegmentedControlItem>
                <SegmentedControlItem id="food">Food Preferences</SegmentedControlItem>
              </SegmentedControl>
            </div>
          } />

          {loading ? (
            <SkeletonText lines={6} />
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <p className="m-0 text-headline-medium text-text-primary">{search ? "Nothing matches that search" : `No ${noun.toLowerCase()}s yet`}</p>
              {!search && <div className="mt-4"><BButton size="small" leadingIcon={RiAddLine} onClick={openAdd}>Add {noun.toLowerCase()}</BButton></div>}
            </div>
          ) : (
            <AgTable label={isTshirt ? "T-shirt sizes" : "Food preferences"}>
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Name</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Sort order</th>
                  <th scope="col" className={agTh}>Status</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id} className={item.isActive ? undefined : "text-text-secondary"}>
                    <td className={cx(agTd, "min-w-52")}>{item[nameKey]}</td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{item.sortOrder}</td>
                    <td className={agTd}><Chip variant="caption" color={item.isActive ? "lime" : "neutral"}>{item.isActive ? "Active" : "Inactive"}</Chip></td>
                    <td className={cx(agTd, "whitespace-nowrap")}>
                      <div className="flex items-center justify-end gap-1">
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${item[nameKey]}`} title="Edit" onClick={() => openEdit(item)} />
                        {/* Deactivate is the only extra action; the API cannot switch an item back on, so inactive rows get no menu. */}
                        {item.isActive && (
                          <RowMenu label={`More actions: ${item[nameKey]}`} items={[
                            { label: "Deactivate", onSelect: () => handleDelete(item), danger: true },
                          ]} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{editingItem ? "Edit" : "Add"} {noun.toLowerCase()}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <Input label={isTshirt ? "Size name" : "Food type"} value={formName} onChange={setFormName} placeholder={isTshirt ? "e.g. XL" : "e.g. Vegetarian"} autoFocus />
              <Input label="Sort order" type="number" inputMode="numeric" value={String(formSort)} onChange={(v) => setFormSort(Number(v) || 0)} />
            </div>
            <DialogFooter>
              <BButton variant="secondary" onClick={() => setFormOpen(false)} disabled={formSaving}>Cancel</BButton>
              <BButton onClick={handleSave} disabled={formSaving || !formName.trim()}>{formSaving ? "Saving…" : "Save"}</BButton>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
