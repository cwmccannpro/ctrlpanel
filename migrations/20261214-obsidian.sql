-- Only the default for newly provisioned accounts changes. Preserve all saved settings.
alter table public.user_settings alter column accent_color set default '#f52229';
