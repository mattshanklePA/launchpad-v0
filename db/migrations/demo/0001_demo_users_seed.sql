select set_config('demo.seed_password', 'CHANGE-ME-BEFORE-RUNNING', false);
-- ^ THE PASSWORD LINE. Edit the text between the second pair of quotes, keep
-- the quotes, and change nothing else on the line. Every account created below
-- gets that one password. Do not save the edited script anywhere shared.

-- Keystone: universal demo site user seed (U3-2, issue 494).
--
-- Run by a person, on the demo site's own database.
-- Run it after 0000_demo_database_setup.sql. Nobody runs it for you: no deploy, test
-- or build touches it.
--
-- It does not remove users already in that database. It only adds the ones
-- below, and only when their email is not there yet, so running it twice
-- changes nothing. An account that already exists keeps its current password.
--
-- The script holds no usable password. If the first line still says the
-- placeholder, it stops with a plain error and adds nobody.
--
-- The same three people tell the story on every site: someone who sends an
-- idea, someone who reviews it, a leader who decides.
--   Dana Whitfield (submitter), Alan Brooks and Jordan Pierce (reviewers, each
--   for one component), Avery Lang (admin, the executive view).
-- Every other component with sample ideas has one submitter and one reviewer.
--
-- Every email below is at agency.example, and each one that files or decides a
-- sample idea matches lib/seedSubmissionsDemo.ts (lib/seedUsersDemo.test.ts
-- checks the two agree). A mismatch shows an empty queue, not an error.
--
-- business_unit values are the component codes and office values are the
-- office codes in lib/tenant/demo.ts. job_role values come from its
-- submitterRoles. A code that is not in that file shows as a raw code.

-- Stop with a plain error if the password line was not edited.
do $$
begin
  if current_setting('demo.seed_password') = 'CHANGE-ME-BEFORE-RUNNING' then
    raise exception 'Set the password first: edit the first line of this script, replace CHANGE-ME-BEFORE-RUNNING with the password for the demo accounts, then run it again.';
  end if;
end
$$;

-- Executive view (no component, so the agency-wide roll-up)
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-avery-lang', 'avery.lang@agency.example', 'Avery Lang', 'admin', current_setting('demo.seed_password'), 'manager', null, null, now()
where not exists (select 1 from users where email = 'avery.lang@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';

-- Reviewers (one per component)
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-alan-brooks', 'alan.brooks@agency.example', 'Alan Brooks', 'reviewer', current_setting('demo.seed_password'), 'manager', 'ocfo', null, now()
where not exists (select 1 from users where email = 'alan.brooks@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-jordan-pierce', 'jordan.pierce@agency.example', 'Jordan Pierce', 'reviewer', current_setting('demo.seed_password'), 'manager', 'acq', null, now()
where not exists (select 1 from users where email = 'jordan.pierce@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-irene-marsh', 'irene.marsh@agency.example', 'Irene Marsh', 'reviewer', current_setting('demo.seed_password'), 'manager', 'hc', null, now()
where not exists (select 1 from users where email = 'irene.marsh@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-oscar-tirrell', 'oscar.tirrell@agency.example', 'Oscar Tirrell', 'reviewer', current_setting('demo.seed_password'), 'manager', 'ocio', null, now()
where not exists (select 1 from users where email = 'oscar.tirrell@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-grace-lindqvist', 'grace.lindqvist@agency.example', 'Grace Lindqvist', 'reviewer', current_setting('demo.seed_password'), 'manager', 'cx', null, now()
where not exists (select 1 from users where email = 'grace.lindqvist@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-peter-vance', 'peter.vance@agency.example', 'Peter Vance', 'reviewer', current_setting('demo.seed_password'), 'manager', 'mission', null, now()
where not exists (select 1 from users where email = 'peter.vance@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';

-- Submitters (one per component)
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-dana-whitfield', 'dana.whitfield@agency.example', 'Dana Whitfield', 'submitter', current_setting('demo.seed_password'), 'analyst', 'ocfo', 'financial_operations', now()
where not exists (select 1 from users where email = 'dana.whitfield@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-tessa-bloom', 'tessa.bloom@agency.example', 'Tessa Bloom', 'submitter', current_setting('demo.seed_password'), 'analyst', 'hc', 'talent_acquisition', now()
where not exists (select 1 from users where email = 'tessa.bloom@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-colin-ashby', 'colin.ashby@agency.example', 'Colin Ashby', 'submitter', current_setting('demo.seed_password'), 'analyst', 'acq', 'contracting_operations', now()
where not exists (select 1 from users where email = 'colin.ashby@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-ruth-keller', 'ruth.keller@agency.example', 'Ruth Keller', 'submitter', current_setting('demo.seed_password'), 'analyst', 'ocio', 'enterprise_architecture', now()
where not exists (select 1 from users where email = 'ruth.keller@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-sam-ortega', 'sam.ortega@agency.example', 'Sam Ortega', 'submitter', current_setting('demo.seed_password'), 'analyst', 'cx', 'contact_center_operations', now()
where not exists (select 1 from users where email = 'sam.ortega@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';
insert into users (id, email, name, role, password, job_role, business_unit, office, created_at)
select 'user-demo-maya-fenn', 'maya.fenn@agency.example', 'Maya Fenn', 'submitter', current_setting('demo.seed_password'), 'analyst', 'mission', 'program_delivery', now()
where not exists (select 1 from users where email = 'maya.fenn@agency.example')
  and current_setting('demo.seed_password') <> 'CHANGE-ME-BEFORE-RUNNING';

-- Check: expect at least 13 rows here (1 admin, 6 reviewers, 6 submitters).
select role, count(*) from users group by role order by role;
