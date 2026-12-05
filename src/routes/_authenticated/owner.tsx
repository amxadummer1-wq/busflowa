import { useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { BusFront, CircleUserRound, LockKeyhole, LogOut, MapPin, Pencil, Plus, Ticket, WalletCards } from "lucide-react";

import { BrandLockup } from "@/components/brand-lockup";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { getSignedInAccess } from "@/lib/auth-client";
import { canAccessDashboard, homeForRoles } from "@/lib/role-access";
import {
  createOwnerBus,
  createOwnerConductorAccount,
  getOwnerWorkspace,
  resetOwnerConductorPassword,
  updateOwnerBus,
  updateOwnerConductorAccount,
  updateOwnerPaymentSettings,
} from "@/lib/fleet.functions";
import {
  createOwnerBusSchema,
  createOwnerConductorSchema,
  resetOwnerConductorPasswordSchema,
  updateOwnerBusSchema,
  updateOwnerConductorSchema,
  updateOwnerPaymentSchema,
} from "@/lib/auth-schemas";
import { signOutAndClear } from "@/lib/session-actions";

export const Route = createFileRoute("/_authenticated/owner")({
  head: () => ({
    meta: [
      { title: "Bus Owner workspace | BUS FLOW" },
      { name: "description", content: "Manage your BUS FLOW buses, conductors, payment details, and ticket activity." },
      { property: "og:title", content: "Bus Owner workspace | BUS FLOW" },
      { property: "og:description", content: "Manage your BUS FLOW buses, conductors, payment details, and ticket activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: async () => {
    const access = await getSignedInAccess();
    if (!access) throw redirect({ to: "/auth" });
    if (!canAccessDashboard(access.roles, "bus_owner", access.isActive)) {
      throw redirect({ to: homeForRoles(access.roles, access.isActive) });
    }
    return { access };
  },
  loader: () => getOwnerWorkspace(),
  component: OwnerWorkspace,
});

type BusForm = { busNumber: string; assignedRoute: string; upiId: string; upiPayeeName: string; isActive: boolean };
type ConductorForm = { fullName: string; email: string; phone: string; initialPassword: string; assignedBus: string; assignedRoute: string; isActive: boolean };
const emptyBusForm: BusForm = { busNumber: "", assignedRoute: "", upiId: "", upiPayeeName: "", isActive: true };
const emptyConductorForm: ConductorForm = { fullName: "", email: "", phone: "", initialPassword: "", assignedBus: "", assignedRoute: "", isActive: true };

function OwnerWorkspace() {
  const workspace = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const router = useRouter();
  const navigate = useNavigate({ from: "/owner" });
  const queryClient = useQueryClient();
  const savePayment = useServerFn(updateOwnerPaymentSettings);
  const createBus = useServerFn(createOwnerBus);
  const updateBus = useServerFn(updateOwnerBus);
  const createConductor = useServerFn(createOwnerConductorAccount);
  const updateConductor = useServerFn(updateOwnerConductorAccount);
  const resetPassword = useServerFn(resetOwnerConductorPassword);
  const [payment, setPayment] = useState({ upiId: workspace.profile.upiId, upiPayeeName: workspace.profile.upiPayeeName });
  const [busForm, setBusForm] = useState<BusForm>(emptyBusForm);
  const [conductorForm, setConductorForm] = useState<ConductorForm>(emptyConductorForm);
  const [busDialog, setBusDialog] = useState<"create" | "edit" | null>(null);
  const [conductorDialog, setConductorDialog] = useState<"create" | "edit" | "reset" | null>(null);
  const [selectedBus, setSelectedBus] = useState<(typeof workspace.buses)[number] | null>(null);
  const [selectedConductor, setSelectedConductor] = useState<(typeof workspace.conductors)[number] | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshed(message: string) {
    setNotice(message);
    setErrorText("");
    await router.invalidate();
  }

  async function handleSavePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText("");
    const parsed = updateOwnerPaymentSchema.safeParse(payment);
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check the UPI details.");
      return;
    }
    setBusy(true);
    try {
      await savePayment({ data: parsed.data });
      await refreshed("Owner payment details saved.");
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Payment details could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function openCreateBus() {
    setSelectedBus(null);
    setBusForm(emptyBusForm);
    setErrorText("");
    setBusDialog("create");
  }

  function openEditBus(bus: (typeof workspace.buses)[number]) {
    setSelectedBus(bus);
    setBusForm({ busNumber: bus.busNumber, assignedRoute: bus.assignedRoute, upiId: bus.upiId, upiPayeeName: bus.upiPayeeName, isActive: bus.isActive });
    setErrorText("");
    setBusDialog("edit");
  }

  async function handleBusSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText("");
    const parsed = busDialog === "create"
      ? createOwnerBusSchema.safeParse(busForm)
      : updateOwnerBusSchema.safeParse({ ...busForm, id: selectedBus?.id });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check the bus details.");
      return;
    }
    setBusy(true);
    try {
      if (busDialog === "create") await createBus({ data: parsed.data });
      else await updateBus({ data: parsed.data });
      setBusDialog(null);
      await refreshed(busDialog === "create" ? "Bus added to your fleet." : "Bus details updated.");
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "The bus details could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function openCreateConductor() {
    const firstBus = workspace.buses.find((bus) => bus.isActive);
    setSelectedConductor(null);
    setConductorForm({ ...emptyConductorForm, assignedBus: firstBus?.busNumber ?? "", assignedRoute: firstBus?.assignedRoute ?? "" });
    setErrorText("");
    setConductorDialog("create");
  }

  function openEditConductor(conductor: (typeof workspace.conductors)[number]) {
    setSelectedConductor(conductor);
    setConductorForm({
      fullName: conductor.fullName,
      email: conductor.email,
      phone: conductor.phone,
      initialPassword: "",
      assignedBus: conductor.assignedBus,
      assignedRoute: conductor.assignedRoute,
      isActive: conductor.isActive,
    });
    setErrorText("");
    setConductorDialog("edit");
  }

  async function handleConductorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText("");
    const parsed = conductorDialog === "create"
      ? createOwnerConductorSchema.safeParse(conductorForm)
      : updateOwnerConductorSchema.safeParse({ ...conductorForm, id: selectedConductor?.id });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check the Conductor details.");
      return;
    }
    setBusy(true);
    try {
      if (conductorDialog === "create") await createConductor({ data: parsed.data });
      else await updateConductor({ data: parsed.data });
      setConductorDialog(null);
      await refreshed(conductorDialog === "create" ? "Conductor account created." : "Conductor details updated.");
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "The Conductor account could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedConductor) return;
    setErrorText("");
    const parsed = resetOwnerConductorPasswordSchema.safeParse({ id: selectedConductor.id, password, confirmPassword });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check the new password.");
      return;
    }
    setBusy(true);
    try {
      await resetPassword({ data: parsed.data });
      setConductorDialog(null);
      setPassword("");
      setConfirmPassword("");
      await refreshed("Conductor password reset.");
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "The password could not be reset.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOutAndClear(queryClient);
      await navigate({ to: "/auth", replace: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-background pb-10">
      <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-7"><BrandLockup /><Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out" disabled={busy} onClick={() => void handleSignOut()}><LogOut /></Button></div></header>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-7 sm:py-9">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-sm font-medium text-primary">Bus Owner workspace</p><h1 className="font-display mt-1 text-2xl font-semibold sm:text-3xl">Welcome, {workspace.profile.fullName || access.fullName || "Bus Owner"}</h1><p className="mt-2 text-sm text-muted-foreground">Your fleet, your team, and your payment details.</p></div>
          <div className="rounded-md bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground">{workspace.buses.length} buses · {workspace.conductors.length} conductors</div>
        </section>
        {notice ? <p className="mt-5 rounded-md bg-secondary px-4 py-3 text-sm text-secondary-foreground" role="status">{notice}</p> : null}
        {errorText && !busDialog && !conductorDialog ? <p className="mt-5 rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{errorText}</p> : null}

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
          <section aria-labelledby="owner-buses-title">
            <div className="flex items-end justify-between gap-3"><div><p className="text-sm font-medium text-primary">Fleet</p><h2 id="owner-buses-title" className="font-display mt-1 text-xl font-semibold">Buses &amp; routes</h2></div><Button className="rounded-md" onClick={openCreateBus}><Plus /> Add bus</Button></div>
            {workspace.buses.length ? <div className="mt-3 divide-y divide-border border-y border-border">{workspace.buses.map((bus) => <article key={bus.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-secondary text-primary"><BusFront className="size-5" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{bus.busNumber}</h3><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${bus.isActive ? "bg-chart-2/15 text-chart-2" : "bg-muted text-muted-foreground"}`}>{bus.isActive ? "Active" : "Inactive"}</span></div><p className="mt-1 text-sm text-muted-foreground"><MapPin className="mr-1 inline size-3.5" />{bus.assignedRoute || "No route"}</p><p className="mt-1 text-xs text-muted-foreground">{bus.upiId ? `Bus payment: ${bus.upiId}` : "Using owner payment details"}</p></div></div><Button variant="outline" size="sm" className="rounded-md" onClick={() => openEditBus(bus)}><Pencil /> Edit</Button></article>)}</div> : <EmptyState icon={<BusFront />} title="Your fleet is ready to set up" message="Add a bus and route before creating Conductor accounts." />}
          </section>

          <Card className="rounded-lg border-border/80 p-4 shadow-sm sm:p-5">
            <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><WalletCards className="size-5" /></span><div><h2 className="font-display text-lg font-semibold">Owner UPI details</h2><p className="mt-1 text-xs text-muted-foreground">Used when a bus has no payment override.</p></div></div>
            <form className="mt-4 space-y-3" onSubmit={(event) => void handleSavePayment(event)}>
              <Field label="UPI ID" id="owner-upi-id"><Input id="owner-upi-id" maxLength={120} value={payment.upiId} onChange={(event) => setPayment({ ...payment, upiId: event.target.value })} placeholder="name@bank" /></Field>
              <Field label="Payee name" id="owner-upi-name"><Input id="owner-upi-name" maxLength={120} value={payment.upiPayeeName} onChange={(event) => setPayment({ ...payment, upiPayeeName: event.target.value })} placeholder="Account holder" /></Field>
              {errorText && !busDialog && !conductorDialog ? <p className="text-sm text-destructive" role="alert">{errorText}</p> : null}
              <Button className="w-full rounded-md" type="submit" disabled={busy}>{busy ? "Saving…" : "Save payment details"}</Button>
            </form>
          </Card>
        </div>

        <section className="mt-9" aria-labelledby="owner-conductors-title">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-primary">People and access</p><h2 id="owner-conductors-title" className="font-display mt-1 text-xl font-semibold">Conductors</h2><p className="mt-1 text-sm text-muted-foreground">Create sign-ins and assign conductors to your active fleet.</p></div><Button className="rounded-md" onClick={openCreateConductor} disabled={!workspace.buses.some((bus) => bus.isActive)}><Plus /> Add conductor</Button></div>
          {workspace.conductors.length ? <div className="mt-3 divide-y divide-border border-y border-border">{workspace.conductors.map((conductor) => <article key={conductor.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary"><CircleUserRound className="size-5" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{conductor.fullName}</h3><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${conductor.isActive ? "bg-chart-2/15 text-chart-2" : "bg-muted text-muted-foreground"}`}>{conductor.isActive ? "Active" : "Inactive"}</span></div><p className="mt-1 break-all text-sm text-muted-foreground">{conductor.email}</p><p className="mt-1 text-xs text-muted-foreground">{conductor.assignedBus || "No bus"} · {conductor.assignedRoute || "No route"}</p></div></div><div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label={`Edit ${conductor.fullName}`} title="Edit conductor" onClick={() => openEditConductor(conductor)}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Reset password for ${conductor.fullName}`} title="Reset password" onClick={() => { setSelectedConductor(conductor); setPassword(""); setConfirmPassword(""); setErrorText(""); setConductorDialog("reset"); }}><LockKeyhole /></Button></div></article>)}</div> : <EmptyState icon={<CircleUserRound />} title="No conductors yet" message="Add a conductor after setting up an active bus and route." />}
        </section>

        <section className="mt-9" aria-labelledby="owner-tickets-title">
          <div className="flex items-end justify-between gap-3"><div><p className="text-sm font-medium text-primary">Operations</p><h2 id="owner-tickets-title" className="font-display mt-1 text-xl font-semibold">Ticket activity</h2></div><span className="text-sm text-muted-foreground">Latest {workspace.tickets.length}</span></div>
          {workspace.tickets.length ? <div className="mt-3 divide-y divide-border border-y border-border">{workspace.tickets.map((ticket) => <article key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-semibold">{ticket.ticketCode} · {ticket.busNumber}</h3><p className="mt-1 text-sm text-muted-foreground">{ticket.destination} · ₹{ticket.fareAmount.toFixed(2)}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ticket.paymentStatus === "confirmed" ? "bg-chart-2/15 text-chart-2" : "bg-chart-3/15 text-chart-3"}`}>{ticket.paymentStatus === "confirmed" ? "Paid" : "Pending"}</span><span className="text-xs text-muted-foreground">{new Date(ticket.createdAt).toLocaleString()}</span></div></article>)}</div> : <EmptyState icon={<Ticket />} title="No ticket activity yet" message="Tickets issued by your conductors will appear here." />}
        </section>
      </div>

      <Dialog open={busDialog !== null} onOpenChange={(open) => !open && setBusDialog(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-lg sm:max-w-lg"><DialogHeader><DialogTitle>{busDialog === "create" ? "Add a bus" : "Edit bus and route"}</DialogTitle><DialogDescription>Set the route and optional bus-level UPI override.</DialogDescription></DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleBusSubmit(event)}>
            <Field label="Bus number" id="owner-bus-number"><Input id="owner-bus-number" required maxLength={80} value={busForm.busNumber} onChange={(event) => setBusForm({ ...busForm, busNumber: event.target.value })} /></Field>
            <Field label="Assigned route" id="owner-bus-route"><Input id="owner-bus-route" required maxLength={120} value={busForm.assignedRoute} onChange={(event) => setBusForm({ ...busForm, assignedRoute: event.target.value })} placeholder="e.g. North Station to Central" /></Field>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Bus UPI ID (optional)" id="owner-bus-upi"><Input id="owner-bus-upi" maxLength={120} value={busForm.upiId} onChange={(event) => setBusForm({ ...busForm, upiId: event.target.value })} /></Field><Field label="Payee name" id="owner-bus-payee"><Input id="owner-bus-payee" maxLength={120} value={busForm.upiPayeeName} onChange={(event) => setBusForm({ ...busForm, upiPayeeName: event.target.value })} /></Field></div>
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-3"><div><p className="text-sm font-medium">Bus active</p><p className="text-xs text-muted-foreground">Inactive buses cannot take tickets.</p></div><Switch checked={busForm.isActive} onCheckedChange={(checked) => setBusForm({ ...busForm, isActive: checked })} aria-label="Bus active" /></div>
            {errorText ? <p className="text-sm text-destructive" role="alert">{errorText}</p> : null}
            <DialogFooter className="gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setBusDialog(null)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : busDialog === "create" ? "Add bus" : "Save changes"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={conductorDialog !== null && conductorDialog !== "reset"} onOpenChange={(open) => !open && setConductorDialog(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-lg sm:max-w-lg"><DialogHeader><DialogTitle>{conductorDialog === "create" ? "Add a conductor" : "Edit conductor"}</DialogTitle><DialogDescription>Create a staff sign-in and assign it to your fleet.</DialogDescription></DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleConductorSubmit(event)}>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Full name" id="owner-staff-name"><Input id="owner-staff-name" required maxLength={120} value={conductorForm.fullName} onChange={(event) => setConductorForm({ ...conductorForm, fullName: event.target.value })} /></Field><Field label="Email" id="owner-staff-email"><Input id="owner-staff-email" type="email" required maxLength={255} value={conductorForm.email} onChange={(event) => setConductorForm({ ...conductorForm, email: event.target.value })} /></Field><Field label="Phone" id="owner-staff-phone"><Input id="owner-staff-phone" type="tel" required maxLength={32} value={conductorForm.phone} onChange={(event) => setConductorForm({ ...conductorForm, phone: event.target.value })} /></Field>
              {conductorDialog === "create" ? <Field label="Initial password" id="owner-staff-password"><Input id="owner-staff-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={conductorForm.initialPassword} onChange={(event) => setConductorForm({ ...conductorForm, initialPassword: event.target.value })} /></Field> : null}
              <Field label="Assigned bus" id="owner-staff-bus"><Select value={conductorForm.assignedBus} onValueChange={(assignedBus) => { const bus = workspace.buses.find((item) => item.busNumber === assignedBus); setConductorForm({ ...conductorForm, assignedBus, assignedRoute: bus?.assignedRoute ?? "" }); }}><SelectTrigger id="owner-staff-bus"><SelectValue placeholder="Choose a bus" /></SelectTrigger><SelectContent>{workspace.buses.filter((bus) => bus.isActive || bus.busNumber === conductorForm.assignedBus).map((bus) => <SelectItem key={bus.id} value={bus.busNumber}>{bus.busNumber} · {bus.assignedRoute}</SelectItem>)}</SelectContent></Select></Field>
              <Field label="Assigned route" id="owner-staff-route"><Input id="owner-staff-route" readOnly value={conductorForm.assignedRoute} placeholder="Choose an assigned bus" /></Field>
            </div>
            {conductorDialog === "edit" ? <div className="flex items-center justify-between rounded-md border border-border px-3 py-3"><div><p className="text-sm font-medium">Account active</p><p className="text-xs text-muted-foreground">Inactive staff cannot sign in.</p></div><Switch checked={conductorForm.isActive} onCheckedChange={(checked) => setConductorForm({ ...conductorForm, isActive: checked })} aria-label="Conductor account active" /></div> : null}
            {errorText ? <p className="text-sm text-destructive" role="alert">{errorText}</p> : null}
            <DialogFooter className="gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setConductorDialog(null)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : conductorDialog === "create" ? "Create account" : "Save changes"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={conductorDialog === "reset"} onOpenChange={(open) => !open && setConductorDialog(null)}>
        <DialogContent className="rounded-lg sm:max-w-md"><DialogHeader><DialogTitle>Reset conductor password</DialogTitle><DialogDescription>Set a new sign-in password for {selectedConductor?.fullName ?? "this conductor"}.</DialogDescription></DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleResetPassword(event)}><Field label="New password" id="owner-reset-password"><Input id="owner-reset-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></Field><Field label="Confirm password" id="owner-reset-confirm"><Input id="owner-reset-confirm" type="password" autoComplete="new-password" required maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></Field>{errorText ? <p className="text-sm text-destructive" role="alert">{errorText}</p> : null}<DialogFooter className="gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setConductorDialog(null)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Reset password"}</Button></DialogFooter></form>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <div className="min-w-0"><label className="mb-1.5 block text-sm font-medium" htmlFor={id}>{label}</label>{children}</div>;
}

function EmptyState({ icon, title, message }: { icon: ReactNode; title: string; message: string }) {
  return <Card className="mt-3 rounded-lg border-dashed p-8 text-center shadow-none"><span className="mx-auto grid size-11 place-items-center rounded-md bg-secondary text-primary">{icon}</span><h3 className="mt-3 font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{message}</p></Card>;
}