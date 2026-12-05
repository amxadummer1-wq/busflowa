import { useState, type FormEvent } from "react";
import { createFileRoute, Link, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react";

import { BrandLockup } from "@/components/brand-lockup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { getSignedInAccess } from "@/lib/auth-client";
import { signInSchema } from "@/lib/auth-schemas";
import { canAccessDashboard, homeForRoles } from "@/lib/role-access";

export const Route = createFileRoute("/$slug")({
  head: () => ({
    meta: [
      { title: "Private Admin sign-in | BUS FLOW" },
      { name: "description", content: "Sign in to the private BUS FLOW administration portal." },
      { property: "og:title", content: "Private Admin sign-in | BUS FLOW" },
      { property: "og:description", content: "Sign in to the private BUS FLOW administration portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: async ({ params }) => {
    if (params.slug !== "php.login.admin") throw notFound();
    const access = await getSignedInAccess();
    if (!access) return;
    if (canAccessDashboard(access.roles, "admin", access.isActive)) {
      throw redirect({ to: "/admin" });
    }
    throw redirect({ to: homeForRoles(access.roles, access.isActive) });
  },
  component: AdminPortalLogin,
});

function AdminPortalLogin() {
  const navigate = useNavigate({ from: "/$slug" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText("");
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? "Check your sign-in details.");
      return;
    }

    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      setErrorText("The email or password could not be verified.");
      setBusy(false);
      return;
    }

    try {
      const access = await getSignedInAccess();
      if (access && canAccessDashboard(access.roles, "admin", access.isActive)) {
        await navigate({ to: "/admin", replace: true });
        return;
      }
      await supabase.auth.signOut();
      setErrorText("This sign-in is reserved for an active BUS FLOW Administrator account.");
    } catch {
      await supabase.auth.signOut();
      setErrorText("Unable to verify this account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <section className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><BrandLockup /></div>
        <div className="rounded-lg border border-border bg-card p-5 shadow-lg sm:p-7">
          <p className="text-xs font-semibold uppercase text-primary">Private administration</p>
          <h1 className="font-display mt-2 text-2xl font-semibold">Admin sign-in</h1>
          <p className="mt-2 text-sm text-muted-foreground">Authorized platform accounts only.</p>
          <form className="mt-6 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
            <label className="block text-sm font-medium" htmlFor="portal-email">Email address
              <span className="relative mt-1.5 block"><Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="portal-email" className="h-12 rounded-md pl-10" type="email" autoComplete="username" maxLength={255} required value={email} onChange={(event) => setEmail(event.target.value)} /></span>
            </label>
            <label className="block text-sm font-medium" htmlFor="portal-password">Password
              <span className="relative mt-1.5 block"><LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="portal-password" className="h-12 rounded-md pl-10 pr-12" type={showPassword ? "text" : "password"} autoComplete="current-password" maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /><Button className="absolute right-1 top-1/2 -translate-y-1/2" type="button" variant="ghost" size="icon" aria-label={showPassword ? "Hide password" : "Show password"} title={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff /> : <Eye />}</Button></span>
            </label>
            {errorText ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{errorText}</p> : null}
            <Button className="h-12 w-full rounded-md text-base" type="submit" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" /> : null}Sign in</Button>
          </form>
        </div>
        <p className="mt-5 text-center text-sm text-muted-foreground"><Link className="font-medium text-primary underline-offset-4 hover:underline" to="/auth">Return to BUS FLOW sign-in</Link></p>
      </section>
    </main>
  );
}