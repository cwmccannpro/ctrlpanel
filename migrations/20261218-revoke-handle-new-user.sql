-- handle_new_user() only runs as the auth.users insert trigger. Triggers don't
-- need EXECUTE, so nobody should be able to call it through /rest/v1/rpc.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
