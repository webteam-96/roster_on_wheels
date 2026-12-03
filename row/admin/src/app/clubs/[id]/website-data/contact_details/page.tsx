"use client";

import { SaBack, SaEmpty, SaField, SaFormHeader, SaToolbar, SaYearSelect } from "@/components/sa/SaModuleKit";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { ClubContactDetail } from "@/types/contactDetail";
import { RotaryYear } from "@/types/rotaryYear";
import { getClubContactDetails, createClubContactDetail, updateClubContactDetail, deleteClubContactDetail, getRotaryYears, getClubContactAvailableYears, getClub } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Input, Label, Badge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, Pencil, Trash2, AlertTriangle, Eye, EyeOff, Phone } from "@/components/icons";

import ProtectedRoute from "@/components/ProtectedRoute";
import { ListPageSkeleton } from "@/components/row/AppKit";

export default function ContactDetailsPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [contact, setContact] = useState<ClubContactDetail | null>(null);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  // Listing year filter is data-only (years that actually have a contact); popup uses allYears.
  const [dataYears, setDataYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [formYearId, setFormYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingContact, setLoadingContact] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formIsActive, setFormIsActive] = useState("1");

  // Delete
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const canManage = isSuperAdmin || isAdmin;

  // Initial load
  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const [clubData, years, dyears] = await Promise.all([
          getClub(clubId),
          getRotaryYears(),
          getClubContactAvailableYears(clubId),
        ]);
        setClubName(clubData.clubName);
        setAllYears(years);
        setDataYears(dyears);
        const currentYear = dyears.find((y) => y.isCurrent) || dyears[0];
        if (currentYear) setSelectedYearId(String(currentYear.id));
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load data.");
      } finally {
        setLoading(false);
      }
    }
    fetchInitial();
  }, [clubId]);

  // Fetch contact when year changes
  const fetchContact = useCallback(async (yearId: number) => {
    setLoadingContact(true);
    try {
      const data = await getClubContactDetails(clubId, yearId);
      setContact(data.length > 0 ? data[0] : null);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load contact details.");
    } finally {
      setLoadingContact(false);
    }
  }, [clubId]);

  // After add/delete, refresh the data-only year list.
  const reconcileDataYears = useCallback(async (preferYearId?: number) => {
    let dy: { id: number; yearLabel: string; isCurrent: boolean }[] = [];
    try { dy = await getClubContactAvailableYears(clubId); } catch { return; }
    setDataYears(dy);
    if (preferYearId && dy.find((y) => y.id === preferYearId)) {
      if (String(preferYearId) === selectedYearId) fetchContact(preferYearId);
      else setSelectedYearId(String(preferYearId));
      return;
    }
    if (dy.find((y) => String(y.id) === selectedYearId)) { fetchContact(Number(selectedYearId)); return; }
    const cy = dy.find((y) => y.isCurrent) || dy[0];
    if (cy) setSelectedYearId(String(cy.id)); else { setSelectedYearId(""); setContact(null); }
  }, [clubId, selectedYearId, fetchContact]);

  const currentYearId = allYears.find((y) => y.isCurrent)?.id;

  useEffect(() => {
    if (selectedYearId) {
      fetchContact(Number(selectedYearId));
    } else {
      setContact(null);
    }
  }, [selectedYearId, fetchContact]);

  const openAddDialog = () => {
    setEditing(false);
    setFormEmail("");
    setFormPhone("");
    setFormIsActive("1");
    // Popup year defaults to the listing's selected year, else current rotary year.
    setFormYearId(selectedYearId || (currentYearId ? String(currentYearId) : (allYears[0] ? String(allYears[0].id) : "")));
    setDialogOpen(true);
  };

  const openEditDialog = () => {
    if (!contact) return;
    setEditing(true);
    setFormEmail(contact.email);
    setFormPhone(contact.phone);
    setFormIsActive(contact.isActive ? "1" : "0");
    setFormYearId(selectedYearId);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formEmail.trim()) { setErrorMessage("Please enter an email address."); return; }
    if (!formPhone.trim()) { setErrorMessage("Please enter a phone number."); return; }
    if (!editing && !formYearId) { setErrorMessage("Please select a rotary year."); return; }

    setSaving(true);
    try {
      if (editing && contact) {
        await updateClubContactDetail(clubId, contact.id, {
          email: formEmail.trim(),
          phone: formPhone.trim(),
          isActive: formIsActive === "1",
        });
        setSuccessMessage("Contact detail updated successfully.");
        setDialogOpen(false);
        fetchContact(Number(selectedYearId));
      } else {
        await createClubContactDetail(clubId, {
          yearId: Number(formYearId),
          email: formEmail.trim(),
          phone: formPhone.trim(),
          isActive: formIsActive === "1",
        });
        setSuccessMessage("Contact detail added successfully.");
        setDialogOpen(false);
        // New contact may have created the first data for its year — refresh + jump to it.
        await reconcileDataYears(Number(formYearId));
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save contact detail.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!contact) return;
    try {
      await deleteClubContactDetail(clubId, contact.id);
      setShowDeleteConfirm(false);
      setSuccessMessage("Contact detail deleted successfully.");
      // Deleting the last contact of a year removes it from the data-only filter.
      await reconcileDataYears();
    } catch {
      setShowDeleteConfirm(false);
      setErrorMessage("Failed to delete contact detail.");
    }
  };

  const handleToggleActive = async () => {
    if (!contact) return;
    try {
      await updateClubContactDetail(clubId, contact.id, {
        email: contact.email,
        phone: contact.phone,
        isActive: !contact.isActive,
      });
      setSuccessMessage(contact.isActive ? "Contact detail deactivated." : "Contact detail activated.");
      fetchContact(Number(selectedYearId));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update contact detail status.");
    }
  };

  const yearLabel = dataYears.find((y) => String(y.id) === selectedYearId)?.yearLabel;
  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaFormHeader
          back={<SaBack href={`/clubs/${clubId}/website-data`} label="Back to website data" />}
          title="Contact details"
          lead={<>The email and phone {clubName || "the club"} shows on its website, per Rotary year.</>}
          actions={canManage ? <Button onClick={openAddDialog} disabled={allYears.length === 0}><Plus className="h-4 w-4" />Add contact</Button> : undefined}
        />

        {loading && <ListPageSkeleton />}

        {!loading && dataYears.length > 0 && (
          <SaToolbar>
            <SaYearSelect years={dataYears} value={selectedYearId ? Number(selectedYearId) : null} onChange={(id) => setSelectedYearId(String(id))} />
          </SaToolbar>
        )}

        {loadingContact && <ListPageSkeleton />}

        {!loading && !loadingContact && dataYears.length === 0 && (
          <SaEmpty icon={Phone} title="No contact details yet"
            body={canManage ? "Visitors to the club website see this email and phone number. Add them once per Rotary year." : "No contact details have been added yet."}
            action={canManage ? <Button onClick={openAddDialog} disabled={allYears.length === 0}><Plus className="h-4 w-4" />Add contact</Button> : undefined} />
        )}

        {!loading && !loadingContact && contact && (
          <AgCard>
            <AgSectionHead
              title={yearLabel ? `Contact for ${yearLabel}` : "Contact"}
              hint={contact.isActive ? "Shown on the website" : "Hidden from the website"}
              action={<Badge variant={contact.isActive ? "default" : "secondary"}>{contact.isActive ? "Active" : "Inactive"}</Badge>}
            />
            <dl className="m-0 grid gap-4 sm:grid-cols-2">
              <SaField label="Email">{contact.email}</SaField>
              <SaField label="Phone"><span className="tabular-nums">{contact.phone}</span></SaField>
            </dl>
            {canManage && (
              <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">
                <Button variant="outline" size="sm" className="text-text-error-primary" onClick={() => setShowDeleteConfirm(true)}><Trash2 className="h-4 w-4" />Delete</Button>
                <Button variant="outline" size="sm" onClick={handleToggleActive}>
                  {contact.isActive ? <><EyeOff className="h-4 w-4" />Deactivate</> : <><Eye className="h-4 w-4" />Activate</>}
                </Button>
                <Button size="sm" onClick={openEditDialog}><Pencil className="h-4 w-4" />Edit</Button>
              </div>
            )}
          </AgCard>
        )}

        {/* Add/Edit Contact Detail Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Contact Detail" : "Add Contact Detail"}</DialogTitle>
              <DialogDescription>
                {editing ? "Update the contact detail." : "Enter the email and phone number."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {/* Email */}
              <div className="flex flex-col gap-1.5">
                <Label>Email *</Label>
                <Input
                  type="email"
                  placeholder="email@example.com"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                />
              </div>

              {/* Phone */}
              <div className="flex flex-col gap-1.5">
                <Label>Phone *</Label>
                <Input
                  placeholder="+1 555 123 4567"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                />
              </div>

              {/* Status */}
              <div className="flex flex-col gap-1.5">
                <Label>Status</Label>
                <Select value={formIsActive} onValueChange={setFormIsActive}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Active</SelectItem>
                    <SelectItem value="0">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Rotary Year — only in Add mode (all years) */}
              {!editing && (
                <div className="flex flex-col gap-1.5">
                  <Label>Rotary Year</Label>
                  <Select value={formYearId} onValueChange={setFormYearId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a year" />
                    </SelectTrigger>
                    <SelectContent>
                      {allYears.map((y) => (
                        <SelectItem key={y.id} value={String(y.id)}>
                          {y.yearLabel}{y.isCurrent ? " (Current)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <DialogFooter className="flex-row justify-end">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving || !formEmail.trim() || !formPhone.trim()}>
                {saving ? "Saving..." : editing ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertModal
          open={showDeleteConfirm}
          onOpenChange={(o) => !o && setShowDeleteConfirm(false)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Contact Detail"
          description={
            <>
              Are you sure you want to delete the contact detail for <span className="font-semibold text-text-primary">{contact?.email}</span>? This action cannot be undone.
            </>
          }
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setShowDeleteConfirm(false)}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
