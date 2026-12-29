-- Les administrateurs deja inscrits deviennent generaux : personne ne perd d'acces au deploiement.
-- Le defaut disparait ensuite, afin que toute insertion future annonce le niveau attribue.
alter table admin_allowed_emails add column general_admin boolean not null default true;
alter table admin_allowed_emails alter column general_admin drop default;

create table admin_section_grants (
    admin_id uuid not null references admin_allowed_emails(id) on delete cascade,
    section varchar(32) not null,
    constraint pk_admin_section_grants primary key (admin_id, section),
    constraint ck_admin_section_grants_section check (section in (
        'NOTEBOOK', 'MEDIA', 'AUDIT', 'RADAR', 'PORTAL', 'HOME',
        'GROUP', 'ADVENTURERS', 'MAP', 'SETTINGS', 'LEDGER'
    ))
);
