create table ledger_participants (
    id uuid primary key,
    adventurer_id uuid null references adventurers(id),
    external_name varchar(160) null,
    created_at timestamptz not null,
    constraint uk_ledger_participants_adventurer unique (adventurer_id),
    constraint ck_ledger_participants_identity check ((adventurer_id is null) <> (external_name is null))
);

insert into ledger_participants (id, adventurer_id, external_name, created_at)
select gen_random_uuid(), id, null, now() from adventurers;

create table ledger_expenses (
    id uuid primary key,
    label varchar(160) not null,
    amount_cents bigint not null,
    paid_by uuid not null references ledger_participants(id),
    spent_on date not null,
    split_mode varchar(16) not null,
    created_by varchar(320) not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint ck_ledger_expenses_amount check (amount_cents > 0),
    constraint ck_ledger_expenses_split_mode check (split_mode in ('EQUAL', 'SHARES', 'AMOUNTS'))
);

create index idx_ledger_expenses_paid_by on ledger_expenses (paid_by);

create table ledger_expense_splits (
    expense_id uuid not null references ledger_expenses(id) on delete cascade,
    participant_id uuid not null references ledger_participants(id),
    shares integer null,
    owed_cents bigint not null,
    constraint pk_ledger_expense_splits primary key (expense_id, participant_id),
    constraint ck_ledger_expense_splits_shares check (shares > 0),
    constraint ck_ledger_expense_splits_owed check (owed_cents >= 0)
);

create index idx_ledger_expense_splits_participant on ledger_expense_splits (participant_id);

create table ledger_settlements (
    id uuid primary key,
    from_participant uuid not null references ledger_participants(id),
    to_participant uuid not null references ledger_participants(id),
    amount_cents bigint not null,
    settled_on date not null,
    created_by varchar(320) not null,
    created_at timestamptz not null,
    constraint ck_ledger_settlements_amount check (amount_cents > 0),
    constraint ck_ledger_settlements_participants check (from_participant <> to_participant)
);

create index idx_ledger_settlements_from on ledger_settlements (from_participant);
create index idx_ledger_settlements_to on ledger_settlements (to_participant);
