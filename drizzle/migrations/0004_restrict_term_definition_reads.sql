DROP POLICY IF EXISTS "Public read term definitions" ON public.term_definitions;
REVOKE SELECT ON TABLE public.term_definitions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.term_definitions TO service_role;