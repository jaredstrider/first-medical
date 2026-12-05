-- Applied to project yrngmoerfbclztkovxxl on 2026-12-05 via the Supabase MCP.
-- Reps/CFs can hand a patient task to another staff member (e.g. a CF).
-- The assignee gets access to that patient's file so they can do the follow-up.

create or replace function public.can_access_patient(pid uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (
    select 1 from patients p
    where p.id = pid
      and (
        app_role() = 'admin'
        or (app_role() = 'cf' and p.assigned_cf = auth.uid())
        or (app_role() = 'rep' and p.region_id = app_region())
        or exists (select 1 from tasks t where t.patient_id = p.id and t.assigned_to = auth.uid())
      )
  )
$function$;

create policy patients_task_assignee_select on public.patients
  for select using (
    exists (select 1 from public.tasks t where t.patient_id = patients.id and t.assigned_to = auth.uid())
  );

drop policy tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
  for insert with check (
    app_role() = any (array['admin'::app_role, 'cf'::app_role, 'rep'::app_role])
    and created_by = auth.uid()
    and (patient_id is null or can_access_patient(patient_id))
  );

create or replace function public.notify_task_assigned()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  who text;
  pat text;
begin
  if new.assigned_to is null or new.assigned_to = new.created_by then
    return new;
  end if;
  select full_name into who from profiles where id = new.created_by;
  select first_name || ' ' || last_name into pat from patients where id = new.patient_id;
  insert into notifications (user_id, patient_id, title, body)
  values (
    new.assigned_to,
    new.patient_id,
    'New task from ' || coalesce(who, 'a colleague') || ': ' || new.title,
    coalesce('Patient: ' || pat || '. ', '') || 'Due ' || to_char(new.due_on, 'DD Mon YYYY') || '.'
  );
  return new;
end;
$function$;

create trigger trg_tasks_notify_assigned
  after insert on public.tasks
  for each row execute function public.notify_task_assigned();
