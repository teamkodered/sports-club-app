-- MEDIA LIBRARY: better guesses for NEW files (changes no existing labels)
-- • "Kickboxing" no longer counts as boxing (it put PKA Zoom recordings under KRBA)
-- • sparring gets its own type instead of Training
-- Safe to run again.
create or replace function public.kc_media_guess_discipline(p text) returns text
language sql immutable as $$
  select case
    when p ~* '(krba|\mboxing|\mbox\M|boxers|\mabc\M|england boxing|white collar)' then 'KRBA'
    when p ~* '(\mpka\M|\mkids\M|junior|little|grading|belt)' then 'PKA'
    when p ~* '(fit ?ii ?fight|\mf2f\M|fitness|bootcamp|circuit)' then 'F2F'
    when p ~* '(kode ?red|\mkr\M|kickbox|k-?1|muay|wako|wkn|wkf|\misk\M|ukf)' then 'KR'
    else null end
$$;
create or replace function public.kc_media_guess_category(p text) returns text
language sql immutable as $$
  select case
    when p ~* 'sparring' then 'sparring'
    when p ~* '(grading|belt|black ?belt)' then 'grading'
    when p ~* '(fight|bout|\mvs\M|final|semi|champion|euros|europeans|worlds|world cup|nationals|\mopen\M|tournament|\mcomps?\M|competition|\mshow\M|\mring\M)' then 'fight'
    when p ~* '(training|session|class|pads|drill|seminar|camp|workout)' then 'training'
    when p ~* '(award|presentation|party|christmas|xmas|celebration|charity|open day|trip)' then 'event'
    when p ~* '(promo|advert|\mads?\M|poster|flyer|banner|logo|photoshoot|shoot)' then 'promo'
    else null end
$$;
-- Check: PKA, KRBA, sparring
select public.kc_media_guess_discipline('/x/Derby PKA Kickboxing Zoom') as zoom_brand,
       public.kc_media_guess_discipline('/x/KRBA boxing') as boxing_brand,
       public.kc_media_guess_category('/x/Boxing Sparring/a.mp4') as sparring_type;
