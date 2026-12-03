"use client";

/**
 * District Admin Dashboard — My District Website · Contact Details (V2)
 * ---------------------------------------------------------------------
 * V2 rewrite of /districts/[id]/website-data/contact_details for the DA
 * dashboard shell. districtId comes from useAuth().selectedDistrictId
 * (no /districts/[id] URL param), Back/Save/Cancel honour ?returnTo=
 * (falls back to the My District Website landing) and forward ?yearId=
 * so the top-bar year filter stays in sync across sub-pages.
 *
 * Design palette matches sibling DA dashboard pages:
 *   navy #17458f (headings + primary buttons)
 *   gold #F7A81B (underline accents)
 *   slate 800/600/500 for text
 *   rounded-2xl border border-slate-200 shadow-sm bg-card for cards
 *   inputs border-slate-200 bg-card focus:border-azure
 *
 * Every V1 behaviour is preserved: fetch available years + rotary years,
 * year picker, single-contact per-year card, add/edit dialog, activate /
 * deactivate toggle, delete confirmation, success / error alerts.
 */

import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import { RecordHero, HeroChip, HeroTile } from "@/app/clubs/[id]/recordParts";
import { Button as AgButton } from "@/components/base/buttons/button";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { RotaryYear } from "@/types/rotaryYear";
import {
  getDistrictContactDetails, createDistrictContactDetail, updateDistrictContactDetail,
  deleteDistrictContactDetail, getDistrictContactDetailAvailableYears, getRotaryYears, getDistrict,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";

export default function DistrictAdminContactDetailsPage() {
  const { isSuperAdmin, isAdmin, selectedDistrictId, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;

  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const currentYearId = searchParams.get("yearId");

  // Back target: ?returnTo= (same-site paths only) or the landing, keeping ?yearId=.
  const backDest = returnTo && /^\/(?!\/)/.test(returnTo) ? returnTo : "/district-admin-dashboard/my-district-website";
  const backHref = currentYearId ? `${backDest}${backDest.includes("?") ? "&" : "?"}yearId=${encodeURIComponent(currentYearId)}` : backDest;

  const [districtName, setDistrictName] = useState("");
  const [contact, setContact] = useState<any>(null);
  const [, setAllYears] = useState<RotaryYear[]>([]);
  // Kept for parity with V1 — the full rotary-year catalogue is fetched
  // even though it's only used to backfill the "current" year when the
  // district has no contact-detail rows yet.
  const [, setAllRotaryYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingContact, setLoadingContact] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formIsActive, setFormIsActive] = useState("1");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // This part of the district website IS year-scoped — each Rotary year has its
  // own rows — so editing needs rights for the year on screen.
  const { years: rotaryYears } = useRotaryYears();
  const siteRights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(siteRights, Number(selectedYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(siteRights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  useEffect(() => {
    if (!districtId) return;
    async function fetchInitial() {
      setLoading(true);
      try {
        // Only fetch what the form needs — no more available-years filter
        // (the top-bar ?yearId= drives the listing).
        const [d, allYrs] = await Promise.all([
          getDistrict(districtId),
          getRotaryYears(),
        ]);
        setDistrictName(`District ${d.districtNumber}`);
        setAllRotaryYears(allYrs);
        setAllYears(allYrs);
        // Trust the top-bar year verbatim. If not present, fall back to
        // current RY.
        if (currentYearId) {
          setSelectedYearId(currentYearId);
        } else {
          const cy = allYrs.find((y: any) => y.isCurrent);
          if (cy) setSelectedYearId(String(cy.id));
        }
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [districtId]);

  // React to top-bar year changes verbatim.
  useEffect(() => {
    if (!currentYearId) return;
    if (currentYearId !== selectedYearId) setSelectedYearId(currentYearId);
  }, [currentYearId, selectedYearId]);

  const fetchContact = useCallback(async (yearId: number) => {
    setLoadingContact(true);
    try {
      const data = await getDistrictContactDetails(districtId, yearId);
      setContact(Array.isArray(data) && data.length > 0 ? data[0] : null);
    } catch { setErrorMessage("Failed to load contact details."); }
    finally { setLoadingContact(false); }
  }, [districtId]);

  useEffect(() => {
    if (selectedYearId) fetchContact(Number(selectedYearId));
    else setContact(null);
  }, [selectedYearId, fetchContact]);

  const openAddDialog = () => {
    setEditing(false);
    setFormEmail("");
    setFormPhone("");
    setFormIsActive("1");
    setDialogOpen(true);
  };
  const openEditDialog = () => {
    if (!contact) return;
    setEditing(true);
    setFormEmail(contact.email);
    setFormPhone(contact.phone);
    setFormIsActive(contact.isActive ? "1" : "0");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formEmail.trim()) { setErrorMessage("Please enter an email."); return; }
    if (!formPhone.trim()) { setErrorMessage("Please enter a phone number."); return; }
    setSaving(true);
    try {
      if (editing && contact) {
        await updateDistrictContactDetail(districtId, contact.id, {
          email: formEmail.trim(),
          phone: formPhone.trim(),
          isActive: formIsActive === "1",
        });
        setSuccessMessage("Contact detail updated.");
      } else {
        await createDistrictContactDetail(districtId, {
          yearId: Number(selectedYearId),
          email: formEmail.trim(),
          phone: formPhone.trim(),
          isActive: formIsActive === "1",
        });
        setSuccessMessage("Contact detail added.");
      }
      setDialogOpen(false);
      fetchContact(Number(selectedYearId));
      try {
        const av = await getDistrictContactDetailAvailableYears(districtId);
        if (av.length > 0) setAllYears(av);
      } catch { /* non-fatal */ }
    } catch { setErrorMessage("Failed to save."); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!contact) return;
    try {
      await deleteDistrictContactDetail(districtId, contact.id);
      setShowDeleteConfirm(false);
      setSuccessMessage("Contact detail deleted.");
      fetchContact(Number(selectedYearId));
    } catch {
      setShowDeleteConfirm(false);
      setErrorMessage("Failed to delete.");
    }
  };

  const handleToggleActive = async () => {
    if (!contact) return;
    try {
      await updateDistrictContactDetail(districtId, contact.id, {
        email: contact.email,
        phone: contact.phone,
        isActive: !contact.isActive,
      });
      setSuccessMessage(contact.isActive ? "Deactivated." : "Activated.");
      fetchContact(Number(selectedYearId));
    } catch { setErrorMessage("Failed to update status."); }
  };

  if (!districtId) return null;

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <AgPage>
        <RecordHero
          back={backHref}
          chips={<>{districtName && <HeroChip>{districtName}</HeroChip>}<HeroChip>District website</HeroChip>{contact && <HeroChip dot={contact.isActive ? "#4ADE80" : "#F7A81B"}>{contact.isActive ? "Active" : "Inactive"}</HeroChip>}</>}
          title="Contact details"
          lead="The email and phone shown on the public district website, for the year chosen in the top bar."
          action={canManage && !contact && !loading && !loadingContact && selectedYearId ? <AgButton variant="secondary" onClick={openAddDialog}>Add contact</AgButton> : undefined}
        >
          <HeroTile label="Email" value={loading || loadingContact ? "..." : contact?.email ? "Set" : "Not set"} sub={contact?.email || "for this Rotary year"} />
          <HeroTile label="Phone" value={loading || loadingContact ? "..." : contact?.phone ? "Set" : "Not set"} sub={contact?.phone || "for this Rotary year"} />
          <HeroTile label="Status" value={loading || loadingContact ? "..." : contact ? (contact.isActive ? "Active" : "Inactive") : "Not added"} sub={contact?.isActive ? "visitors see these details" : "not on the website"} />
        </RecordHero>

        {(loading || loadingContact) && <ListSkeleton rows={2} />}

        {!loading && !loadingContact && selectedYearId && !contact && (
          <EmptyCard title="No contact details for this year" text={canManage ? "The email and phone number visitors use to reach the district appear on the website's Contact page. Add them for this Rotary year." : "No contact details have been added for this Rotary year yet."} action={canManage ? <AgButton size="small" onClick={openAddDialog}>Add contact</AgButton> : undefined} />
        )}

        {!loading && !loadingContact && contact && (
          <AgCard className="max-w-3xl">
            <AgSectionHead
              title="On the Contact page"
              hint={contact.isActive ? "Active: visitors see these details." : "Inactive: hidden from the website."}
              action={canManage ? (
                <div className="flex flex-wrap items-center gap-2">
                  <AgButton variant="secondary" size="small" onClick={handleToggleActive}>{contact.isActive ? "Deactivate" : "Activate"}</AgButton>
                  <AgButton variant="secondary" size="small" onClick={openEditDialog}>Edit</AgButton>
                  <AgButton variant="danger" size="small" onClick={() => setShowDeleteConfirm(true)}>Delete</AgButton>
                </div>
              ) : <Badge variant="outline">{contact.isActive ? "Active" : "Inactive"}</Badge>}
            />
            <dl className="m-0 grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-background-secondary-default p-4">
                <dt className="text-caption-1-medium text-text-tertiary">Email</dt>
                <dd className="m-0 mt-1 break-all text-headline-medium text-text-primary">{contact.email}</dd>
              </div>
              <div className="rounded-lg bg-background-secondary-default p-4">
                <dt className="text-caption-1-medium text-text-tertiary">Phone</dt>
                <dd className="m-0 mt-1 text-headline-medium text-text-primary tabular-nums">{contact.phone}</dd>
              </div>
            </dl>
          </AgCard>
        )}

        {/* Add / Edit dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-ink">
                {editing ? "Edit Contact Detail" : "Add Contact Detail"}
              </DialogTitle>
              <DialogDescription>
                {editing ? "Update the contact detail." : "Enter email and phone."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Email *</Label>
                <Input
                  type="email"
                  placeholder="email@example.com"
                  value={formEmail}
                  onChange={e => setFormEmail(e.target.value)}
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>
              <div className="space-y-2">
                <Label>Phone *</Label>
                <Input
                  placeholder="+1 555 123 4567"
                  value={formPhone}
                  onChange={e => setFormPhone(e.target.value)}
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={formIsActive} onValueChange={setFormIsActive}>
                  <SelectTrigger className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Active</SelectItem>
                    <SelectItem value="0">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
                className="border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving || !formEmail.trim() || !formPhone.trim()}
                className="bg-azure hover:bg-mint-ink text-white"
              >
                {saving ? "Saving..." : editing ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertModal
          open={showDeleteConfirm}
          onOpenChange={(o) => !o && setShowDeleteConfirm(false)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Contact Detail"
          description="Are you sure? This action cannot be undone."
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setShowDeleteConfirm(false)}
        />
        <SuccessAlert
          open={!!successMessage}
          title="Success"
          description={successMessage || ""}
          onOk={() => setSuccessMessage(null)}
        />
        <ErrorAlert
          open={!!errorMessage}
          title="Error"
          description={errorMessage || ""}
          onOk={() => setErrorMessage(null)}
        />
      </AgPage>
    </ProtectedRoute>
  );
}
