"use client";


import { AgCard } from "@/components/ag/AgUi";
import HeroTabs from "@/components/ag/HeroTabs";
import { DISTRICTS_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { FontSizeSelect } from "@/app/settings/_ag/SaParts";
import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  getDistrictGovernors, createDistrictGovernor, updateDistrictGovernor,
  deleteDistrictGovernor, searchDistrictGovernorMembers,
  getDistricts, getRotaryYears,
  getDistrictGovernorFilterDistricts, getDistrictGovernorFilterYears,
  uploadDistrictGovernorPhoto, districtGovernorPhotoUrl, DISTRICT_GOVERNOR_PHOTO_PREFIX,
} from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { CardContent } from "@/app/settings/_ag/agUiCompat";
import { Badge } from "@/app/settings/_ag/agUiCompat";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/app/settings/_ag/agUiCompat";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, Pencil, Trash2, AlertTriangle, Crown, X, Camera } from "@/components/icons";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";
import RotaryLoader from "@/components/RotaryLoader";
import SearchableCombo from "@/components/SearchableCombo";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ListPageSkeleton } from "@/components/row/AppKit";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function DistrictGovernorPage() {
  const { isSuperAdmin } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Every district and year
  const [districts, setDistricts] = useState<any[]>([]);
  const [years, setYears] = useState<any[]>([]);
  // Lists for the page filters: only districts / years that have a governor record.
  const [filterDistricts, setFilterDistricts] = useState<any[]>([]);
  const [filterYears, setFilterYears] = useState<any[]>([]);
  const [filterDistrictId, setFilterDistrictId] = useState<string>("all");
  // Year filter defaults to the CURRENT rotary year — set once the years load.
  // "All Years" option intentionally removed; the list is always year-scoped.
  const [filterYearId, setFilterYearId] = useState<string>("");

  // Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  // Form
  const [formDistrictId, setFormDistrictId] = useState("");
  const [formYearId, setFormYearId] = useState("");
  const [formMemberId, setFormMemberId] = useState<number | null>(null);
  const [formMemberName, setFormMemberName] = useState("");
  const [formProfilePhoto, setFormProfilePhoto] = useState("");
  // Some districts have a governor who is not a member of any club. That DG has no member record,
  // so the name, contacts and photo are entered here instead of being read from a profile.
  const [nonMember, setNonMember] = useState(false);
  const [formEmail, setFormEmail] = useState("");
  const [formMobile, setFormMobile] = useState("");
  const [uploading, setUploading] = useState(false);
  const photoCrop = useImageCropUpload();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  // Member search
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const searchTimeout = useRef<NodeJS.Timeout | null>(null);

  const fetchItems = useCallback(async () => {
    // Year filter is mandatory (no "All Years"); skip the call until it's chosen.
    if (!filterYearId) { setItems([]); setLoading(false); return; }
    setLoading(true);
    try {
      const data = await getDistrictGovernors(
        filterDistrictId !== "all" ? Number(filterDistrictId) : undefined,
        Number(filterYearId)
      );
      setItems(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to load.");
    } finally {
      setLoading(false);
    }
  }, [filterDistrictId, filterYearId]);

  // Districts / years that have governor records. Run again after a save or delete.
  const refreshFilterDropdowns = useCallback(async () => {
    try {
      const [fd, fy] = await Promise.all([getDistrictGovernorFilterDistricts(), getDistrictGovernorFilterYears()]);
      setFilterDistricts(Array.isArray(fd) ? fd : []);
      const list: any[] = Array.isArray(fy) ? fy : [];
      setFilterYears(list);
      // Start on the current year when it has records, else the latest year that has. Never
      // overwrite a year the user picked.
      const start = list.find((x) => x.isCurrent) ?? list[0];
      if (start) setFilterYearId((prev) => prev || String(start.id));
      else setLoading(false);
    } catch { setLoading(false); setErrorMessage("Failed to load the district and year filters."); }
  }, []);

  useEffect(() => {
    // Every district and year, for the Add/Edit dialog.
    Promise.all([getDistricts(1, 1000), getRotaryYears()]).then(([d, y]) => {
      setDistricts((Array.isArray(d) ? d : (d as any).items || []).sort((a: any, b: any) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true })));
      setYears(Array.isArray(y) ? y : []);
    }).catch(() => { setErrorMessage("Failed to load districts and Rotary years."); });
    refreshFilterDropdowns();
  }, [refreshFilterDropdowns]);

  useEffect(() => { if (filterYearId) fetchItems(); }, [fetchItems, filterYearId]);

  const handleMemberSearch = (val: string) => {
    setMemberSearch(val);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (val.length < 2) { setMemberResults([]); setSearched(false); return; }
    setSearching(true);
    searchTimeout.current = setTimeout(async () => {
      try {
        const results = await searchDistrictGovernorMembers(val);
        setMemberResults(results || []);
      } catch { setMemberResults([]); }
      finally { setSearching(false); setSearched(true); }
    }, 400);
  };

  const selectMember = (m: any) => {
    setFormMemberId(m.memberId);
    setFormMemberName(m.memberName);
    setFormProfilePhoto(m.profilePhoto || "");
    setNonMember(false);
    setFormEmail("");
    setFormMobile("");
    setMemberSearch("");
    setMemberResults([]);
    setSearched(false);
  };

  // No member matched the search — keep what was typed as the name and let the rest be filled in.
  const useAsNonMember = () => {
    setFormMemberId(null);
    setFormMemberName(memberSearch.trim());
    setFormProfilePhoto("");
    setFormEmail("");
    setFormMobile("");
    setNonMember(true);
    setMemberResults([]);
    setSearched(false);
  };

  const clearMember = () => {
    setFormMemberId(null);
    setFormMemberName("");
    setFormProfilePhoto("");
    setFormEmail("");
    setFormMobile("");
    setNonMember(false);
    setSearched(false);
  };

  const openAdd = () => {
    setEditing(null);
    setFormDistrictId("");
    setFormYearId("");
    clearMember();
    setMemberSearch("");
    setMemberResults([]);
    setDialogOpen(true);
    setTimeout(() => { if (editorRef.current) editorRef.current.innerHTML = ""; }, 100);
  };

  const openEdit = (item: any) => {
    setEditing(item);
    setFormDistrictId(String(item.districtId));
    setFormYearId(String(item.yearId));
    setFormMemberId(item.memberId);
    setFormMemberName(item.memberName || "");
    setFormProfilePhoto(item.profilePhoto || "");
    // No member linked → this DG is not a member of any club; their own contacts are editable.
    setNonMember(!item.memberId);
    setFormEmail(item.memberId ? "" : (item.email || ""));
    setFormMobile(item.memberId ? "" : (item.mobile || ""));
    setMemberSearch("");
    setMemberResults([]);
    setSearched(false);
    setDialogOpen(true);
    setTimeout(() => { if (editorRef.current) editorRef.current.innerHTML = item.description || ""; }, 100);
  };

  const handleCropSave = async (blob: Blob) => {
    setUploading(true);
    try {
      const file = new File([blob], "dg-profile.png", { type: "image/png" });
      const { path } = await uploadDistrictGovernorPhoto(file);
      setFormProfilePhoto(path);
      photoCrop.cancel();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to upload photo.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!formDistrictId) { setErrorMessage("District is required."); return; }
    if (!formYearId) { setErrorMessage("Rotary Year is required."); return; }
    if (!formMemberName.trim()) { setErrorMessage(nonMember ? "Name is required." : "Member is required."); return; }

    // Photos are stored filename-only; strip our folder back off a value loaded from a record.
    const photo = formProfilePhoto.includes(DISTRICT_GOVERNOR_PHOTO_PREFIX)
      ? formProfilePhoto.split(DISTRICT_GOVERNOR_PHOTO_PREFIX).pop() || null
      : formProfilePhoto || null;

    const payload = {
      districtId: Number(formDistrictId),
      yearId: Number(formYearId),
      memberId: formMemberId,
      memberName: formMemberName.trim(),
      description: editorRef.current?.innerHTML?.trim() || null,
      profilePhoto: photo,
      // Ignored by the API when a member is linked — their profile stays the source of truth.
      email: formEmail.trim() || null,
      mobile: formMobile.trim() || null,
    };

    setSaving(true);
    try {
      if (editing) {
        await updateDistrictGovernor(editing.id, payload);
        setSuccessMessage("District Governor updated.");
      } else {
        await createDistrictGovernor(payload);
        setSuccessMessage("District Governor added.");
      }
      setDialogOpen(false);
      await Promise.all([fetchItems(), refreshFilterDropdowns()]);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDistrictGovernor(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("District Governor deleted.");
      await Promise.all([fetchItems(), refreshFilterDropdowns()]);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to delete.");
      setDeleteTarget(null);
    }
  };

  const execCommand = (cmd: string, value?: string) => {
    document.execCommand(cmd, false, value);
    editorRef.current?.focus();
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center py-20">
          <h3 className="text-lg font-semibold">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage District Governors.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <AgHero
          tabs={<HeroTabs tabs={DISTRICTS_TABS} label="Districts" />}
          swapKey="district-governor"
          chips={<><HeroChip>All districts</HeroChip><HeroChip>{items[0]?.yearLabel ? `RY ${items[0].yearLabel}` : "By rotary year"}</HeroChip></>}
          title="District Governor"
          lead="Manage district governors by rotary year."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {/* The list reloads when either filter changes, so there is no Apply button. */}
              <div className="w-40 rounded-lg bg-background-primary-default text-text-primary">
                <SearchableCombo
                  value={filterDistrictId === "all" ? "" : filterDistrictId}
                  onChange={(v) => setFilterDistrictId(v || "all")}
                  options={filterDistricts.map((d: any) => ({ value: String(d.id), label: String(d.districtNumber) }))}
                  placeholder="All districts" className="h-10 !bg-background-primary-default !text-text-primary"
                  searchPlaceholder="District number"
                  emptyText="No district matches."
                  allowClear
                />
              </div>
              <div className="w-56 rounded-lg bg-background-primary-default text-text-primary">
                <SearchableCombo
                  value={filterYearId}
                  onChange={(v) => { if (v) setFilterYearId(v); }}
                  options={filterYears.map((y: any) => ({ value: String(y.id), label: `${y.yearLabel}${y.isCurrent ? " (Current)" : ""}` }))}
                  placeholder="Select year" className="h-10 !bg-background-primary-default !text-text-primary"
                  searchPlaceholder="Rotary year"
                  emptyText="No year matches."
                />
              </div>
              <Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" />Add District Governor</Button>
            </div>
          }
        >
          <HeroTile label="Governors listed" value={items.length} sub="For the filters below" />
          <HeroTile label="Districts covered" value={new Set(items.map((i: any) => i.districtId)).size} sub={`of ${districts.length} districts`} />
          <HeroTile label="With photo" value={items.filter((i: any) => i.profilePhoto).length} sub="Shown in the app" />
          <HeroTile label="Active" value={items.filter((i: any) => !(i.isActive === 0 || i.isActive === false)).length} sub="Marked active" />
        </AgHero>

        {/* Filters sit in the header next to Add (owner 8 Dec). */}
        <AgCard padded={false}>

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-20"><ListPageSkeleton /></div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center py-20 text-center">
            <Crown className="h-12 w-12 text-text-secondary mb-4" />
            <h3 className="text-lg font-semibold">No district governors found</h3>
            <p className="text-text-secondary mt-2">Click &quot;Add District Governor&quot; to assign one.</p>
          </div>
        ) : (
            <CardContent className="border-t border-separator-border p-0">
              <Table>
                <TableHeader className="bg-background-secondary-default">
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Photo</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>District</TableHead>
                    <TableHead>Rotary Year</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item: any, idx: number) => {
                    // Phase 4 kill-switch: row is "inactive" if its district or zone is inactive.
                    const rowInactive = item.isActive === 0 || item.isActive === false;
                    return (
                    <TableRow key={item.id}>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell>
                        {/* Initials underneath; the photo covers them and hides itself if the file is missing. */}
                        <span className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-background-secondary-default text-caption-1-medium text-text-secondary">
                          {item.memberName?.charAt(0)}
                          {item.profilePhoto && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={districtGovernorPhotoUrl(item.profilePhoto)} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 size-full rounded-full object-cover" />
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{item.memberName}</span>
                          {!item.memberId && <Badge variant="outline">Not a member</Badge>}
                          {rowInactive && <Badge variant="destructive">Inactive</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums">{item.districtNumber}</TableCell>
                      <TableCell><Badge variant="outline">{item.yearLabel}</Badge></TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" aria-label="Edit district governor" onClick={() => openEdit(item)}><Pencil className="h-4 w-4" /></Button>
                          <Button
                            aria-label="Delete district governor"
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            disabled={rowInactive}
                            title={rowInactive ? "Inactive: reactivate from Districts page" : undefined}
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
        )}
        </AgCard>

        {/* Add/Edit Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit District Governor" : "Add District Governor"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>District <span className="text-destructive">*</span></Label>
                  <Select value={formDistrictId} onValueChange={setFormDistrictId}>
                    <SelectTrigger><SelectValue placeholder="Select district" /></SelectTrigger>
                    <SelectContent>
                      {districts.map((d: any) => (
                        <SelectItem key={d.id} value={String(d.id)}>{d.districtNumber}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Rotary Year <span className="text-destructive">*</span></Label>
                  <Select value={formYearId} onValueChange={setFormYearId}>
                    <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                    <SelectContent>
                      {years.map((y: any) => (
                        <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Member Search — a governor who is not a member of any club is entered by hand below */}
              <div className="space-y-1.5">
                <Label>Search Member <span className="text-destructive">*</span></Label>
                {nonMember ? (
                  <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Badge variant="secondary">Not a member</Badge>
                      <button
                        type="button"
                        onClick={clearMember}
                        className="text-xs text-primary underline"
                      >
                        Search member instead
                      </button>
                    </div>
                    <div className="flex items-start gap-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-primary/5 border-2 border-dashed border-primary/30 flex items-center justify-center">
                        {formProfilePhoto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={districtGovernorPhotoUrl(formProfilePhoto)} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Camera className="h-7 w-7 text-text-secondary" />
                        )}
                      </div>
                      <div className="space-y-2">
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          className="hidden"
                          ref={fileInputRef}
                          onChange={(e) => { const f = e.target.files?.[0]; if (f) photoCrop.startCrop(f); e.target.value = ""; }}
                        />
                        <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                          <Camera className="mr-2 h-4 w-4" />{formProfilePhoto ? "Change Photo" : "Upload Photo"}
                        </Button>
                        {formProfilePhoto && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => setFormProfilePhoto("")}>Remove</Button>
                        )}
                        <p className="text-xs text-text-secondary">JPG, PNG or WEBP, max 5 MB.</p>
                        {photoCrop.error && <p className="text-xs text-destructive">{photoCrop.error}</p>}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Name <span className="text-destructive">*</span></Label>
                      <Input value={formMemberName} onChange={(e) => setFormMemberName(e.target.value)} placeholder="Full name" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Email</Label>
                        <Input type="email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} placeholder="name@example.com" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Mobile</Label>
                        <Input value={formMobile} onChange={(e) => setFormMobile(e.target.value)} placeholder="10-digit mobile" />
                      </div>
                    </div>
                    <p className="text-xs text-text-secondary">
                      Reports and emails for this district use these contacts, so add them if the governor should receive them.
                    </p>
                  </div>
                ) : formMemberId ? (
                  <div className="flex items-center gap-3 p-3 border rounded-lg bg-muted/30">
                    {formProfilePhoto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={districtGovernorPhotoUrl(formProfilePhoto)} alt="" className="w-10 h-10 rounded-full object-cover" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">{formMemberName.charAt(0)}</div>
                    )}
                    <div className="flex-1">
                      <p className="font-medium text-sm">{formMemberName}</p>
                    </div>
                    <button aria-label="Remove member" onClick={clearMember} className="text-destructive"><X className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <div className="relative">
                    <Input
                      placeholder="Search by name, mobile or email..."
                      value={memberSearch}
                      onChange={(e) => handleMemberSearch(e.target.value)}
                    />
                    {searching && <div className="absolute right-3 top-2.5"><RotaryLoader size="sm" /></div>}
                    {memberResults.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-card border rounded-lg shadow-lg max-h-60 overflow-y-auto">
                        {memberResults.map((m: any) => (
                          <button
                            key={m.memberId}
                            className="w-full flex items-center gap-3 p-3 hover:bg-muted/50 text-left border-b last:border-0"
                            onClick={() => selectMember(m)}
                          >
                            {m.profilePhoto ? (
                              <img src={`${API_URL}${m.profilePhoto}`} alt="" className="w-8 h-8 rounded-full object-cover" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-bold">{m.memberName?.charAt(0)}</div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{m.memberName}</p>
                              <p className="text-xs text-text-secondary">{m.clubName} · {m.districtNumber}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {searched && !searching && memberResults.length === 0 && memberSearch.trim().length >= 2 && (
                      <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-dashed p-3">
                        <p className="text-sm text-text-secondary">
                          No member found for &quot;{memberSearch.trim()}&quot;.
                        </p>
                        <Button type="button" variant="outline" size="sm" onClick={useAsNonMember}>
                          Add as non-member
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Rich Text Editor */}
              <div className="space-y-1.5">
                <Label>Description</Label>
                <div className="flex flex-wrap gap-1 border rounded-t-lg p-2 bg-muted/50">
                  <Button type="button" variant="ghost" size="sm" onClick={() => execCommand("bold")}><b>B</b></Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => execCommand("italic")}><i>I</i></Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => execCommand("underline")}><u>U</u></Button>
                  <span className="w-px bg-border mx-1" />
                  <Button type="button" variant="ghost" size="sm" onClick={() => execCommand("insertUnorderedList")}>UL</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => execCommand("insertOrderedList")}>OL</Button>
                  <span className="w-px bg-border mx-1" />
                  <Button type="button" variant="ghost" size="sm" onClick={() => {
                    const url = prompt("Enter image URL:");
                    if (url) execCommand("insertImage", url);
                  }}>IMG</Button>
                  <span className="w-px bg-border mx-1" />
                  <FontSizeSelect onPick={(v) => execCommand("fontSize", v)} />
                  <input type="color" className="h-8 w-8 cursor-pointer border rounded" onChange={(e) => execCommand("foreColor", e.target.value)} title="Text Color" />
                </div>
                <div
                  ref={editorRef}
                  contentEditable
                  className="min-h-[150px] border border-t-0 rounded-b-lg p-4 focus:outline-hidden focus:ring-2 focus:ring-primary/20 prose prose-sm max-w-none"
                  suppressContentEditableWarning
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <RotaryLoader size="sm" /> : (editing ? "Update" : "Save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Crop dialog — square, to match the circular frames the photo appears in */}
        <ImageCropDialog
          open={photoCrop.open}
          imageSrc={photoCrop.imageSrc}
          aspect={1}
          maxOutputWidth={1200}
          title="Crop Profile Photo"
          saving={uploading}
          onCancel={photoCrop.cancel}
          onSave={handleCropSave}
        />

        {/* Delete Confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete District Governor"
          description={`Are you sure you want to delete ${deleteTarget?.memberName}? This cannot be undone.`}
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </ProtectedRoute>
  );
}
