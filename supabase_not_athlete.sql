-- Not an athlete (Dec 2026): PT clients / app testers kept off the athlete register, athlete dashboard and Reports
-- (their app access and PT register stay as they are).
alter table students add column if not exists not_athlete boolean default false;
