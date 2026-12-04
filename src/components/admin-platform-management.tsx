import { useState, type FormEvent, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BusFront, CircleUserRound, Pencil, Plus, Route as RouteIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createBusOwnerAccount, updateBusOwnerAccount } from "@/lib/admin.functions";
import {
  createBusOwnerSchema,
  createBusSchema,
  updateBusOwnerSchema,
  updateBusSchema,
} from "@/lib/auth-schemas";
import { createManagedBus, updateManagedBus } from "@/lib/fleet.functions";
import type { BusOwnerRecord, FleetBusRecord } from "@/lib/fleet.functions";

type OwnerForm = {
  fullName: string;
  email: string;
  phone: string;
  initialPassword: string;
  isActive: boolean;
};

type BusForm = {
  ownerId: string;
  busNumber: string;
  assignedRoute: string;
  upiId: string;
  upiPayeeName: string;
  isActive: boolean;
};

const emptyOwnerForm: OwnerForm = { fullName: "", email: "", phone: "", initialPassword: "", isActive: true };
const emptyBusForm: BusForm = { ownerId: "", busNumber: "", assignedRoute: "", upiId: "", upiPayeeName: "", isActive: true };

export function AdminPlatformManagement({
  owners,
  buses,
  onChanged,
}: {
  owners: BusOwnerRecord[];
  buses: FleetBusRecord[];
  onChanged: () => Promise<void>;
}) {
  const createOwner = useServerFn(createBusOwnerAccount);
  const updateOwner = useServerFn(updateBusOwnerAccount);
  const createBus = useServerFn(createManagedBus);
  const updateBus = useServerFn(updateManagedBus);
  const [ownerDialog, setOwnerDialog] = useState<"create" | "edit" | null>(null);
  const [busDialog, setBusDialog] = useState<"create" | "edit" | null>(null);
  const [selectedOwner, setSelectedOwner] = useState<BusOwnerRecord | null>(null);
  const [selectedBus, setSelectedBus] = useState<FleetBusRecord | null>(null);
  const [ownerForm, setOwnerForm] = useState<OwnerForm>(emptyOwnerForm);
  const [busForm, setBusForm] = useState<BusForm>(emptyBusForm);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [notice, setNotice] = useState("");

  function openCreateOwner() {
    setSelectedOwner(null);
    setOwnerForm(emptyOwnerForm);
    setErrorText("");
    setOwnerDialog("create");
  }

  function openEditOwner(owner: BusOwnerRecord) {
    setSelectedOwner(owner);
    setOwnerForm({ fullName: owner.fullName, email: owner.email, phone: owner.phone, initialPassword: "", isActive: owner.isActive });
    setErrorText("");
    setOwnerDialog("edit");
  }

  function openCreateBus() {
    setSelectedBus(null);
    setBusForm({ ...emptyBusForm, ownerId: owners[0]?.id ?? "" });
    setErrorText("");
    setBusDialog("create");
  }

  function openEditBus(bus: FleetBusRecord) {
    setSelectedBus(bus);
    setBusForm({
      ownerId: bus.ownerId,
      busNumber: bus.busNumber,
      assignedRoute: bus.assignedRoute,
      upiId: bus.upiId,
      upiPayeeName: bus.upiPayeeName,
      isActive: bus.isActive,
    });
    setErrorText("");
    setBusDialog("edit");
  }

  async function handleOwnerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText("");
    const parsed = ownerDialog === "create"
      ? createBusOwnerSchema.safeParse(ownerForm)
      : updateBusOwnerSchema.safeParse({ ...ownerForm, id: selectedOwner?.id });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check the Bus Owner details.");
      return;
    }
    setBusy(true);
    try {
      if (ownerDialog === "create") await createOwner({ data: parsed.data });
      else await updateOwner({ data: parsed.data });
      setOwnerDialog(null);
      setNotice(ownerDialog === "create" ? "Bus Owner account created." : "Bus Owner details updated.");
      await onChanged();
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "The Bus Owner details could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBusSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText("");
    const parsed = busDialog === "create"
      ? createBusSchema.safeParse(busForm)
      : updateBusSchema.safeParse({ ...busForm, id: selectedBus?.id });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check the bus details.");
      return;
    }
    setBusy(true);
    try {
      if (busDialog === "create") await createBus({ data: parsed.data });
      else await updateBus({ data: parsed.data });
      setBusDialog(null);
      setNotice(busDialog === "create" ? "Bus added to the fleet." : "Bus details updated.");
      await onChanged();
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "The bus details could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 space-y-10">
      {notice ? <p className="rounded-md bg-secondary px-4 py-3 text-sm text-secondary-foreground" role="status">{notice}</p> : null}

      <section id="owners" className="scroll-mt-6" aria-labelledby="owners-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-primary">Platform accounts</p>
            <h2 id="owners-title" className="font-display mt-1 text-xl font-semibold">Bus Owners</h2>
            <p className="mt-1 text-sm text-muted-foreground">Create and manage owner accounts and access status.</p>
          </div>
          <Button className="rounded-md" onClick={openCreateOwner}>
            <Plus /> Add Bus Owner
          </Button>
        </div>
        {owners.length ? (
          <div className="mt-4 divide-y divide-border border-y border-border">
            {owners.map((owner) => (
              <article key={owner.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary"><CircleUserRound className="size-5" /></span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{owner.fullName}</h3>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${owner.isActive ? "bg-chart-2/15 text-chart-2" : "bg-muted text-muted-foreground"}`}>{owner.isActive ? "Active" : "Inactive"}</span>
                    </div>
                    <p className="mt-1 break-all text-sm text-muted-foreground">{owner.email} · {owner.busCount} bus{owner.busCount === 1 ? "" : "es"}</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" className="rounded-md" onClick={() => openEditOwner(owner)}><Pencil /> Edit</Button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyRows icon={<CircleUserRound />} title="No Bus Owners yet" description="Create the first owner account to begin managing fleets." />
        )}
      </section>

      <section id="fleet" className="scroll-mt-6" aria-labelledby="fleet-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-primary">Fleet configuration</p>
            <h2 id="fleet-title" className="font-display mt-1 text-xl font-semibold">Buses &amp; routes</h2>
            <p className="mt-1 text-sm text-muted-foreground">Routes are assigned to a bus and remain scoped to its owner.</p>
          </div>
          <Button className="rounded-md" onClick={openCreateBus} disabled={!owners.length}><Plus /> Add bus</Button>
        </div>
        {buses.length ? (
          <div className="mt-4 divide-y divide-border border-y border-border">
            {buses.map((bus) => (
              <article key={bus.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-secondary text-primary"><BusFront className="size-5" /></span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{bus.busNumber}</h3><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${bus.isActive ? "bg-chart-2/15 text-chart-2" : "bg-muted text-muted-foreground"}`}>{bus.isActive ? "Active" : "Inactive"}</span></div>
                    <p className="mt-1 text-sm text-muted-foreground"><RouteIcon className="mr-1 inline size-3.5" />{bus.assignedRoute || "No route"} · {bus.ownerName}</p>
                    {bus.upiId ? <p className="mt-1 text-xs text-muted-foreground">Bus UPI override: {bus.upiId}</p> : null}
                  </div>
                </div>
                <Button variant="outline" size="sm" className="rounded-md" onClick={() => openEditBus(bus)}><Pencil /> Edit</Button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyRows icon={<BusFront />} title="No buses yet" description="Add a bus and its route to start setting up the fleet." />
        )}
      </section>

      <Dialog open={ownerDialog !== null} onOpenChange={(open) => !open && setOwnerDialog(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{ownerDialog === "create" ? "Create Bus Owner account" : "Edit Bus Owner"}</DialogTitle>
            <DialogDescription>{ownerDialog === "create" ? "Set up a sign-in for a new fleet owner." : "Update the owner’s contact details or account status."}</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleOwnerSubmit(event)}>
            <Field label="Full name" id="owner-full-name"><Input id="owner-full-name" required maxLength={120} value={ownerForm.fullName} onChange={(event) => setOwnerForm({ ...ownerForm, fullName: event.target.value })} /></Field>
            <Field label="Email" id="owner-email"><Input id="owner-email" type="email" required maxLength={255} value={ownerForm.email} onChange={(event) => setOwnerForm({ ...ownerForm, email: event.target.value })} /></Field>
            <Field label="Phone" id="owner-phone"><Input id="owner-phone" type="tel" required maxLength={32} value={ownerForm.phone} onChange={(event) => setOwnerForm({ ...ownerForm, phone: event.target.value })} /></Field>
            {ownerDialog === "create" ? <Field label="Initial password" id="owner-password"><Input id="owner-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={ownerForm.initialPassword} onChange={(event) => setOwnerForm({ ...ownerForm, initialPassword: event.target.value })} /></Field> : (
              <div className="flex items-center justify-between rounded-md border border-border px-3 py-3"><div><p className="text-sm font-medium">Account active</p><p className="text-xs text-muted-foreground">Inactive owners cannot sign in.</p></div><Switch checked={ownerForm.isActive} onCheckedChange={(checked) => setOwnerForm({ ...ownerForm, isActive: checked })} aria-label="Bus Owner account active" /></div>
            )}
            {errorText ? <p className="text-sm text-destructive" role="alert">{errorText}</p> : null}
            <DialogFooter className="gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setOwnerDialog(null)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : ownerDialog === "create" ? "Create account" : "Save changes"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={busDialog !== null} onOpenChange={(open) => !open && setBusDialog(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-lg sm:max-w-lg">
          <DialogHeader><DialogTitle>{busDialog === "create" ? "Add a bus" : "Edit bus and route"}</DialogTitle><DialogDescription>Assign a fleet owner and set optional bus-level payment details.</DialogDescription></DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleBusSubmit(event)}>
            <Field label="Bus Owner" id="bus-owner"><Select value={busForm.ownerId} onValueChange={(ownerId) => setBusForm({ ...busForm, ownerId })}><SelectTrigger id="bus-owner"><SelectValue placeholder="Choose an owner" /></SelectTrigger><SelectContent>{owners.map((owner) => <SelectItem key={owner.id} value={owner.id}>{owner.fullName}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Bus number" id="bus-number"><Input id="bus-number" required maxLength={80} value={busForm.busNumber} onChange={(event) => setBusForm({ ...busForm, busNumber: event.target.value })} /></Field>
            <Field label="Assigned route" id="bus-route"><Input id="bus-route" required maxLength={120} value={busForm.assignedRoute} onChange={(event) => setBusForm({ ...busForm, assignedRoute: event.target.value })} placeholder="e.g. North Station to Central" /></Field>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Bus UPI ID (optional)" id="bus-upi"><Input id="bus-upi" maxLength={120} value={busForm.upiId} onChange={(event) => setBusForm({ ...busForm, upiId: event.target.value })} /></Field><Field label="Payee name" id="bus-payee"><Input id="bus-payee" maxLength={120} value={busForm.upiPayeeName} onChange={(event) => setBusForm({ ...busForm, upiPayeeName: event.target.value })} /></Field></div>
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-3"><div><p className="text-sm font-medium">Bus active</p><p className="text-xs text-muted-foreground">Inactive buses cannot take tickets.</p></div><Switch checked={busForm.isActive} onCheckedChange={(checked) => setBusForm({ ...busForm, isActive: checked })} aria-label="Bus active" /></div>
            {errorText ? <p className="text-sm text-destructive" role="alert">{errorText}</p> : null}
            <DialogFooter className="gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setBusDialog(null)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : busDialog === "create" ? "Add bus" : "Save changes"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <div className="min-w-0"><label className="mb-1.5 block text-sm font-medium" htmlFor={id}>{label}</label>{children}</div>;
}

function EmptyRows({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return <Card className="mt-4 rounded-lg border-dashed p-8 text-center shadow-none"><span className="mx-auto grid size-11 place-items-center rounded-md bg-secondary text-primary">{icon}</span><h3 className="mt-3 font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{description}</p></Card>;
}