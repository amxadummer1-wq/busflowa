CREATE OR REPLACE FUNCTION public.conductor_can_read_bus(_user_id uuid, _bus_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.buses AS assigned_bus
    JOIN public.profiles AS conductor_profile ON conductor_profile.id = _user_id
    JOIN public.user_roles AS conductor_role
      ON conductor_role.user_id = _user_id
      AND conductor_role.role = 'conductor'::public.app_role
    WHERE assigned_bus.id = _bus_id
      AND assigned_bus.is_active = true
      AND conductor_profile.is_active = true
      AND conductor_profile.assigned_bus = assigned_bus.bus_number
      AND conductor_profile.assigned_route = assigned_bus.assigned_route
  );
$$;
REVOKE ALL ON FUNCTION public.conductor_can_read_bus(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conductor_can_read_bus(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.bus_owner_can_read_conductor(_owner_id uuid, _conductor_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS conductor_profile
    JOIN public.user_roles AS conductor_role
      ON conductor_role.user_id = conductor_profile.id
      AND conductor_role.role = 'conductor'::public.app_role
    JOIN public.user_roles AS owner_role
      ON owner_role.user_id = _owner_id
      AND owner_role.role = 'bus_owner'::public.app_role
    JOIN public.buses AS owner_bus
      ON owner_bus.owner_id = _owner_id
      AND owner_bus.bus_number = conductor_profile.assigned_bus
      AND owner_bus.assigned_route = conductor_profile.assigned_route
      AND owner_bus.is_active = true
    WHERE conductor_profile.id = _conductor_profile_id
      AND conductor_profile.is_active = true
  );
$$;
REVOKE ALL ON FUNCTION public.bus_owner_can_read_conductor(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bus_owner_can_read_conductor(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "Conductors read their assigned active buses" ON public.buses;
CREATE POLICY "Conductors read their assigned active buses"
ON public.buses
FOR SELECT
TO authenticated
USING (public.conductor_can_read_bus(auth.uid(), id));

DROP POLICY IF EXISTS "Bus owners read conductors assigned to their buses" ON public.profiles;
CREATE POLICY "Bus owners read conductors assigned to their buses"
ON public.profiles
FOR SELECT
TO authenticated
USING (public.bus_owner_can_read_conductor(auth.uid(), id));

INSERT INTO public.user_roles (user_id, role)
SELECT profile.id, 'bus_owner'::public.app_role
FROM public.profiles AS profile
WHERE NOT EXISTS (
  SELECT 1
  FROM public.user_roles AS existing_role
  WHERE existing_role.user_id = profile.id
)
ON CONFLICT (user_id, role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_bus_flow_auth_user_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  profile_email text := lower(nullif(btrim(NEW.email), ''));
  profile_name text := left(btrim(coalesce(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', '')), 120);
  profile_phone text := left(btrim(coalesce(NEW.raw_user_meta_data ->> 'phone', '')), 32);
BEGIN
  IF profile_name = '' THEN
    profile_name := left(coalesce(nullif(split_part(coalesce(profile_email, ''), '@', 1), ''), 'BUS FLOW user'), 120);
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (NEW.id, profile_email, profile_name, profile_phone)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        phone = EXCLUDED.phone,
        updated_at = now();

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'bus_owner'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_bus_flow_auth_user_created() FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.handle_bus_flow_auth_user_created() IS 'Creates a profile and assigns the limited public Bus Owner role to new public accounts; platform privileges are assigned only through authorized provisioning.';