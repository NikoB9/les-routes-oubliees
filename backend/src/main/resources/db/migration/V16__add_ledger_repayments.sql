create table ledger_repayments (
    id uuid primary key,
    from_participant uuid not null references ledger_participants(id),
    to_participant uuid not null references ledger_participants(id),
    amount_cents bigint not null,
    declared_on date not null,
    declared_by varchar(320) not null,
    created_at timestamptz not null,
    constraint uk_ledger_repayments_pair unique (from_participant, to_participant),
    constraint ck_ledger_repayments_amount check (amount_cents > 0),
    constraint ck_ledger_repayments_participants check (from_participant <> to_participant)
);

create index idx_ledger_repayments_to on ledger_repayments (to_participant);
