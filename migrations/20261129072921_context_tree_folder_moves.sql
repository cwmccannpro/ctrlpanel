-- Context folder moves keep the subtree, its empty folders, and row order in one transaction.
create or replace function public.move_context_folder(
  p_from_project uuid, p_from text, p_to_project uuid, p_to text, p_order jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  owner_id uuid := auth.uid();
  from_section text := 'contextFolders-' || coalesce(p_from_project::text, 'all');
  to_section text := 'contextFolders-' || coalesce(p_to_project::text, 'all');
  from_tree text := coalesce(chr(1) || 'projects/' || p_from_project::text || '/', '') || p_from;
  to_tree text := coalesce(chr(1) || 'projects/' || p_to_project::text || '/', '') || p_to;
  prefs jsonb;
  source_folders jsonb;
  destination_folders jsonb;
  moved_folders jsonb;
  source_parent text;
  tree_order jsonb;
  source_exists boolean;
  destination_exists boolean;
  longest_path integer;
begin
  if owner_id is null then raise exception 'Not authenticated'; end if;
  if jsonb_typeof(p_order) is distinct from 'object' then raise exception 'Folder order must be an object.'; end if;
  if nullif(p_from, '') is null or nullif(p_to, '') is null
      or strpos(p_from || p_to, chr(1)) > 0
      or (from_section = to_section and (p_to = p_from or starts_with(p_to, p_from || '/'))) then
    raise exception 'Choose a folder outside the branch you are moving.';
  end if;
  if exists (
    select 1 from unnest(array[p_from_project, p_to_project]) as scope(project_id)
    where scope.project_id is not null and not exists (
      select 1 from projects p where p.id = scope.project_id and p.user_id = owner_id
    )
  ) then raise exception 'Project is unavailable.'; end if;

  -- Lock the settings row before reading the folder catalog and saved order.
  prefs := merge_ui_preferences('contextTreeOrder', '{}'::jsonb);
  source_folders := coalesce(prefs -> from_section, '{}'::jsonb);
  destination_folders := coalesce(prefs -> to_section, '{}'::jsonb);
  with paths as (
    select key as path, from_section as section from jsonb_object_keys(source_folders) as folder(key)
    union all
    select key, to_section from jsonb_object_keys(destination_folders) as folder(key)
    union all
    select trim(both '/' from regexp_replace(btrim(replace(folder, chr(92), '/')), '([[:space:]]*/)+[[:space:]]*', '/', 'g')),
           'contextFolders-' || coalesce(project_id::text, 'all')
    from knowledge_notes
    where user_id = owner_id
      and (project_id is not distinct from p_from_project or project_id is not distinct from p_to_project)
  )
  select bool_or(section = from_section and (path = p_from or starts_with(path, p_from || '/'))),
         bool_or(section = to_section and (path = p_to or starts_with(path, p_to || '/'))),
         max(length(p_to) + length(path) - length(p_from))
           filter (where section = from_section and (path = p_from or starts_with(path, p_from || '/')))
  into source_exists, destination_exists, longest_path from paths;
  if source_exists is not true then raise exception 'This folder no longer exists. Reload and try again.'; end if;
  if destination_exists then raise exception 'A folder with this name already exists at the destination.'; end if;
  if longest_path > 500 then raise exception 'Folder paths must be at most 500 characters.'; end if;

  with branch as (
    select id, folder, trim(both '/' from regexp_replace(btrim(replace(folder, chr(92), '/')), '([[:space:]]*/)+[[:space:]]*', '/', 'g')) as path
    from knowledge_notes
    where user_id = owner_id and project_id is not distinct from p_from_project
  )
  update knowledge_notes n set
    folder = p_to || substr(branch.path, length(p_from) + 1),
    project_id = p_to_project,
    aliases = array(select distinct alias from unnest(n.aliases || array[n.title, n.folder || '/' || n.title]) as old(alias))
  from branch
  where n.id = branch.id and n.user_id = owner_id and n.project_id is not distinct from p_from_project
    and n.folder = branch.folder and (branch.path = p_from or starts_with(branch.path, p_from || '/'));

  select coalesce(jsonb_object_agg(p_to || substr(key, length(p_from) + 1), value)
           filter (where key = p_from or starts_with(key, p_from || '/')), '{}'::jsonb),
         coalesce(jsonb_object_agg(key, value)
           filter (where key <> p_from and not starts_with(key, p_from || '/')), '{}'::jsonb)
  into moved_folders, source_folders from jsonb_each(source_folders);
  source_parent := regexp_replace(p_from, '(^|/)[^/]+$', '');
  if source_parent <> '' then source_folders := source_folders || jsonb_build_object(source_parent, true); end if;
  if from_section = to_section then destination_folders := source_folders; end if;
  prefs := prefs || jsonb_build_object(from_section, source_folders)
    || jsonb_build_object(to_section, destination_folders || moved_folders || jsonb_build_object(p_to, true));

  select coalesce(jsonb_object_agg(
           case when key = from_tree or starts_with(key, from_tree || '/')
             then to_tree || substr(key, length(from_tree) + 1) else key end, value
         ) filter (where key <> to_tree and not starts_with(key, to_tree || '/')), '{}'::jsonb)
  into tree_order from jsonb_each(prefs -> 'contextTreeOrder');
  update user_settings
  set ui_preferences = jsonb_set(prefs, '{contextTreeOrder}', tree_order || p_order), updated_at = now()
  where user_id = owner_id;
end;
$$;
revoke all on function public.move_context_folder(uuid, text, uuid, text, jsonb) from public, anon;
grant execute on function public.move_context_folder(uuid, text, uuid, text, jsonb) to authenticated;
