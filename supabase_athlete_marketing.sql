-- 🥊 Athlete marketing: your own ideas can be saved for an athlete as well as for a club.
-- Only the check on the club name changes. No existing rows are changed or removed.
alter table post_ideas drop constraint if exists post_ideas_brand_check;
alter table post_ideas add constraint post_ideas_brand_check check (brand in ('PKA', 'KRBA', 'KR') or brand ~ '^A_[A-Z]+$');
