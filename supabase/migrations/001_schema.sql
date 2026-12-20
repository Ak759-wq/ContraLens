create table cases(id uuid primary key, owner_id uuid not null, data jsonb not null, created_at timestamptz default now(), updated_at timestamptz default now());
create index cases_by_owner on cases(owner_id);
create table documents(id uuid primary key, case_id uuid references cases on delete cascade not null, data jsonb not null, created_at timestamptz default now());
create unique index document_hash on documents(case_id,(data->>'hash'));
create table source_excerpts(id text primary key, document_id uuid references documents on delete cascade not null, data jsonb not null, created_at timestamptz default now());
create table entities(id text primary key, case_id uuid references cases on delete cascade not null, name text not null, created_at timestamptz default now());
create table events(id text primary key, case_id uuid references cases on delete cascade not null, name text not null, created_at timestamptz default now());
create table claims(id text primary key, document_id uuid references documents on delete cascade not null, excerpt_id text references source_excerpts on delete cascade, entity_id text references entities on delete cascade, event_id text references events on delete cascade, data jsonb not null, created_at timestamptz default now());
create table findings(id text primary key, case_id uuid references cases on delete cascade not null, data jsonb not null, created_at timestamptz default now());
create table claim_relationships(finding_id text references findings on delete cascade, claim_id text references claims on delete cascade, created_at timestamptz default now(), primary key(finding_id,claim_id));
create table review_decisions(id uuid primary key, finding_id text references findings on delete cascade not null, data jsonb not null, created_at timestamptz default now());
create table investigation_activity(id uuid primary key, case_id uuid references cases on delete cascade not null, data jsonb not null, created_at timestamptz default now());
create table evaluation_runs(id uuid primary key, owner_id uuid not null, data jsonb not null, created_at timestamptz default now());
create index runs_by_owner on evaluation_runs(owner_id, created_at desc);
create table evaluation_results(run_id uuid references evaluation_runs on delete cascade, example_id text, data jsonb not null, created_at timestamptz default now(), primary key(run_id,example_id));
do $$ declare t text; begin
foreach t in array array['cases','documents','source_excerpts','entities','events','claims','findings','claim_relationships','review_decisions','investigation_activity','evaluation_runs','evaluation_results'] loop
execute format('alter table %I enable row level security',t);
end loop;
end $$;
create index on claims(document_id);
create index on claims(entity_id,event_id);
create index on findings(case_id);
create index on review_decisions(finding_id);
create index on investigation_activity(case_id);
