-- Enquiries that booked an intro online (website "New booking" email) but were saved as
-- Not started / Contacted by the automatic email import. Run STEP 1, check the list, then STEP 2.

-- STEP 1: preview
select name, contact_phone, status, intro_date, intro_label, enquiry_date
from enquiries
where intro_date is not null and status in ('not_started', 'contacted')
order by intro_date desc;

-- STEP 2: move them to Trial booked (their intro date and notes stay as they are)
-- update enquiries set status = 'trial_booked', updated_at = now()
-- where intro_date is not null and status in ('not_started', 'contacted');
