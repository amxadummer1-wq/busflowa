import { useState, type FormEvent } from "react";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { BusFront, LogOut, MapPin, TicketCheck, WalletCards } from "lucide-react";

import { BrandLockup } from "@/components/brand-lockup";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getSignedInAccess } from "@/lib/auth-client";
import { canAccessDashboard, homeForRoles } from "@/lib/role-access";
import { confirmConductorTicketPayment, createConductorTicket, getConductorWorkspace } from "@/lib/ticketing.functions";
import { createTicketSchema } from "@/lib/auth-schemas";
import { signOutAndClear } from "@/lib/session-actions";

export const Route = createFileRoute("/_authenticated/conductor")({
  head: () => ({
    meta: [
      { title: "Conductor workspace | BUS FLOW" },
      { name: "description", content: "Create bus tickets and confirm UPI payments in BUS FLOW." },
      { property: "og:title", content: "Conductor workspace | BUS FLOW" },
      { property: "og:description", content: "Create bus tickets and confirm UPI payments in BUS FLOW." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: async () => {
    const access = await getSignedInAccess();
    if (!access) throw redirect({ to: "/auth" });
    if (!canAccessDashboard(access.roles, "conductor", access.isActive)) {
      throw redirect({ to: homeForRoles(access.roles, access.isActive) });
    }
    return { access };
  },
  loader: () => getConductorWorkspace(),
  component: ConductorWorkspace,
});

type TicketInput = {
  busId: string;
  boardingPoint: string;
  destination: string;
  passengerCount: string;
  fareAmount: string;
};

const emptyTicket: TicketInput = {
  busId: "",
  boardingPoint: "",
  destination: "",
  passengerCount: "1",
  fareAmount: "",
};

function ConductorWorkspace() {
  const workspace = Route.useLoaderData();
  const { access } = Route.useRouteContext();
  const router = useRouter();
  const navigate = useNavigate({ from: "/conductor" });
  const queryClient = useQueryClient();
  const createTicket = useServerFn(createConductorTicket);
  const confirmPayment = useServerFn(confirmConductorTicketPayment);
  const [form, setForm] = useState<TicketInput>({ ...emptyTicket, busId: workspace.bus?.id ?? "" });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [errorText, setErrorText] = useState("");

  function setField<Key extends keyof TicketInput>(key: Key, value: TicketInput[Key]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleCreateTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    setErrorText("");
    if (!workspace.bus) {
      setErrorText("Ask your Bus Owner or administrator to assign an active bus and route.");
      return;
    }
    const parsed = createTicketSchema.safeParse({
      ...form,
      passengerCount: Number(form.passengerCount),
      fareAmount: Number(form.fareAmount),
    });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check the ticket details.");
      return;
    }
    setBusy(true);
    try {
      await createTicket({ data: parsed.data });
      setForm({ ...emptyTicket, busId: workspace.bus.id });
      setFeedback("Ticket created. Show the payment QR and confirm after checking the receipt.");
      await router.invalidate();
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "The ticket could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(ticketId: string) {
    setBusy(true);
    setErrorText("");
    setFeedback("");
    try {
      await confirmPayment({ data: { id: ticketId } });
      setFeedback("Payment confirmed. The issued ticket QR is ready.");
      await router.invalidate();
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Payment could not be confirmed.");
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
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-7">
          <BrandLockup />
          <Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out" disabled={busy} onClick={() => void handleSignOut()}>
            <LogOut />
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-7 sm:py-9">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-primary">Conductor workspace</p>
            <h1 className="font-display mt-1 text-2xl font-semibold sm:text-3xl">Welcome, {access.fullName || workspace.conductorName || "Conductor"}</h1>
            <p className="mt-2 text-sm text-muted-foreground">Issue tickets and record payment after checking the passenger’s receipt.</p>
          </div>
          <div className="flex items-center gap-2 rounded-md bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground">
            <BusFront className="size-4" /> {workspace.bus?.busNumber ?? "No active bus"}
          </div>
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="Assigned service">
          <Card className="flex items-center gap-3 rounded-lg border-border/80 p-4 shadow-sm">
            <span className="grid size-10 place-items-center rounded-md bg-secondary text-primary"><BusFront className="size-5" /></span>
            <div><p className="text-xs text-muted-foreground">Assigned bus</p><p className="mt-1 font-semibold">{workspace.bus?.busNumber ?? "Not assigned"}</p></div>
          </Card>
          <Card className="flex items-center gap-3 rounded-lg border-border/80 p-4 shadow-sm">
            <span className="grid size-10 place-items-center rounded-md bg-secondary text-primary"><MapPin className="size-5" /></span>
            <div><p className="text-xs text-muted-foreground">Assigned route</p><p className="mt-1 font-semibold">{workspace.bus?.assignedRoute || "Not assigned"}</p></div>
          </Card>
        </section>

        {workspace.assignmentIssue ? (
          <div className="mt-6 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
            {workspace.assignmentIssue}
          </div>
        ) : null}
        {workspace.bus && !workspace.bus.paymentReady ? (
          <div className="mt-6 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
            Payment details are not ready. Ask the Bus Owner to add a UPI ID and payee name before creating tickets.
          </div>
        ) : null}
        {feedback ? <p className="mt-5 rounded-md bg-secondary px-4 py-3 text-sm text-secondary-foreground" role="status">{feedback}</p> : null}
        {errorText ? <p className="mt-5 rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{errorText}</p> : null}

        <Card className="mt-6 rounded-lg border-border/80 p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><TicketCheck className="size-5" /></span>
            <div><h2 className="font-display text-lg font-semibold">Create a ticket</h2><p className="mt-1 text-sm text-muted-foreground">UPI payment will use this bus’s setting, or the owner’s UPI ID.</p></div>
          </div>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void handleCreateTicket(event)}>
            <label className="text-sm font-medium">Boarding point
              <Input className="mt-1.5 h-11 rounded-md" required maxLength={120} value={form.boardingPoint} onChange={(event) => setField("boardingPoint", event.target.value)} placeholder="Boarding stop" />
            </label>
            <label className="text-sm font-medium">Destination
              <Input className="mt-1.5 h-11 rounded-md" required maxLength={120} value={form.destination} onChange={(event) => setField("destination", event.target.value)} placeholder="Destination stop" />
            </label>
            <label className="text-sm font-medium">Passengers
              <Input className="mt-1.5 h-11 rounded-md" type="number" min="1" step="1" required value={form.passengerCount} onChange={(event) => setField("passengerCount", event.target.value)} />
            </label>
            <label className="text-sm font-medium">Fare (INR)
              <Input className="mt-1.5 h-11 rounded-md" type="number" min="0.01" step="0.01" required value={form.fareAmount} onChange={(event) => setField("fareAmount", event.target.value)} placeholder="0.00" />
            </label>
            <Button className="h-11 rounded-md sm:col-span-2" type="submit" disabled={busy || !workspace.bus || !workspace.bus.paymentReady}>
              <WalletCards /> {busy ? "Working…" : "Create ticket & show payment QR"}
            </Button>
          </form>
        </Card>

        <section className="mt-8" aria-labelledby="recent-tickets-title">
          <div className="flex items-end justify-between gap-3">
            <div><h2 id="recent-tickets-title" className="font-display text-lg font-semibold">Recent tickets</h2><p className="mt-1 text-sm text-muted-foreground">Pending tickets stay unissued until payment is checked.</p></div>
            <span className="text-sm text-muted-foreground">{workspace.tickets.length} shown</span>
          </div>
          {workspace.tickets.length ? (
            <div className="mt-4 divide-y divide-border border-y border-border">
              {workspace.tickets.map((ticket) => (
                <article key={ticket.id} className="grid gap-5 py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{ticket.boardingPoint} <span aria-hidden="true">→</span> {ticket.destination}</h3>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ticket.paymentStatus === "confirmed" ? "bg-chart-2/15 text-chart-2" : "bg-chart-3/15 text-chart-3"}`}>
                        {ticket.paymentStatus === "confirmed" ? "Paid · ticket issued" : "Payment pending"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{ticket.ticketCode} · {ticket.passengerCount} passenger{ticket.passengerCount === 1 ? "" : "s"} · ₹{ticket.fareAmount.toFixed(2)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{ticket.busNumber} · {ticket.assignedRoute}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {ticket.paymentStatus === "pending" ? (
                      <>
                        <div className="rounded-md border border-border bg-card p-2" aria-label={`UPI payment QR for ticket ${ticket.ticketCode}`}>
                          <QRCodeSVG value={ticket.upiUri} size={132} level="M" includeMargin />
                        </div>
                        <div className="max-w-48 text-xs text-muted-foreground"><p className="font-semibold text-foreground">Pay to {ticket.upiPayeeName}</p><p className="mt-1 break-all">{ticket.upiId}</p><p className="mt-2">Scan with a UPI app. Confirm only after checking the receipt.</p>
                          <Button className="mt-3" size="sm" disabled={busy} onClick={() => void handleConfirm(ticket.id)}>Confirm payment</Button>
                        </div>
                      </>
                    ) : (
                      <div className="rounded-md border border-border bg-card p-2" aria-label={`Issued ticket QR ${ticket.ticketCode}`}>
                        <QRCodeSVG value={ticket.ticketQrValue} size={132} level="M" includeMargin />
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="border-y border-border py-12 text-center"><TicketCheck className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 text-sm font-medium">No tickets yet</p><p className="mt-1 text-sm text-muted-foreground">New bookings will appear here.</p></div>
          )}
        </section>
      </div>
    </main>
  );
}