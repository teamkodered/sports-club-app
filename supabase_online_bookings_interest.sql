-- Website booking emails: the class they picked is what they're INTERESTED in -- their intro is arranged by
-- conversation afterwards (and then picked up from the club calendar). This takes the made-up intro date off
-- the ones the email import saved. The class they picked stays (shown as "Interested in …").
-- Run STEP 1, check the list, then STEP 2.

-- STEP 1: preview
select name, contact_phone, status, intro_date, intro_label, enquiry_date
from enquiries
where notes like 'Booked online:%' and intro_date is not null and intro_class_id is null
  and status in ('not_started', 'contacted')
order by enquiry_date desc;

-- STEP 2: take the intro date off (status, notes and the class they picked stay as they are)
-- update enquiries set intro_date = null, updated_at = now()
-- where notes like 'Booked online:%' and intro_date is not null and intro_class_id is null
--   and status in ('not_started', 'contacted');
