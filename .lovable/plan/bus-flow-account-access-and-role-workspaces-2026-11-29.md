# BUS FLOW: Account Access and Role Workspaces

## Goal
Make account access reliable and finish the requested Head Admin, Bus Owner, and Conductor workflows while keeping `/php.login.admin` as the dedicated developer-admin entry.

## Work

1. **Repair account access**
   - Resolve the profile/fleet access-policy loop that currently makes profile checks fail during login.
   - Keep privileges exclusively in `user_roles`; public account creation must never grant Admin or Head Admin access.
   - Show actionable account-creation and sign-in errors, including weak-password feedback.

2. **Separate the three login paths**
   - Keep the ordinary sign-in screen for password and Google sign-in only; remove “Continue with Lovable.”
   - Change public account creation to create a Bus Owner account only.
   - Add a dedicated Head Admin login at the exact `/php.login.admin` URL, with no public link from the ordinary login page. Only accounts already assigned the protected Admin/Head Admin role may enter the platform workspace.
   - Route Bus Owners to `/owner`, Conductors to `/conductor`, and Head Admins to `/admin`; reject inactive or unauthorized accounts.

3. **Finish role workspaces**
   - Head Admin: platform overview and management of Bus Owners, buses, routes, and conductors, in addition to the existing staff tools.
   - Bus Owner: own-fleet overview, bus/route and conductor management, owner UPI details, bus-level UPI overrides, and ticket activity.
   - Conductor: assigned bus/route, passenger and destination/fare entry, payment QR, issued ticket QR, and recent tickets.

4. **Complete ticket payment flow**
   - Generate a payment URI/QR for the entered fare using the bus UPI ID first, then the assigned owner’s UPI ID.
   - Keep a ticket pending until the Conductor checks the payment receipt and confirms it; render the issued QR ticket with its current payment state.

5. **Polish and verify**
   - Use the existing realistic bus asset on the automatic splash-to-login flow.
   - Run the relevant role/ticket tests and project checks, then exercise account access and the ticket flow in the preview.

## Technical approach
- Preserve the existing TanStack Start and Lovable Cloud auth structure; add the literal dotted admin URL without replacing the router or adding a public Admin signup.
- Break recursive row-access checks with narrow `SECURITY DEFINER` helpers; preserve row-level restrictions and owner/fleet scoping.
- Assign the public Bus Owner role only through a trusted signup trigger; keep conductor and platform-admin role assignment privileged and server-verified.
- Use existing server functions and generated database types; apply schema changes through Lovable Database migrations.

## Acceptance checks
- New public registrations receive Bus Owner, never Admin/Head Admin; existing role-based users reach only their authorized workspace.
- `/php.login.admin` shows the dedicated login and rejects accounts without a platform-admin role.
- Profile access works without recursive-policy errors; Google and password login remain available; the Lovable option is absent.
- Owner/bus UPI precedence, pending-to-confirmed payment, and ticket QR behavior are exercised end-to-end.
- Tests and the latest preview build report success.