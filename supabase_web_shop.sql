-- krsportz.co.uk STOCK: which Cimac code each size on the website is (74 sizes, read from the shop on 22 Dec 2026).
-- Only adds a new table. Doesn't change your stock, sales or the website. Safe to run again.
-- rule: cimac = follow Cimac's list · out = always out of stock · leave = never touch it
-- 15 of these sizes aren't on Cimac's 6 Nov list: they carry the code Cimac's pattern would give them, count as out,
-- and come back in stock by themselves if that code appears on a later list.
create table if not exists public.web_shop_links (
  variation_id bigint primary key, product_id bigint not null, product text not null, option text not null,
  supplier_code text, rule text not null default 'cimac' check (rule in ('cimac', 'out', 'leave')),
  sort int not null default 0, pushed_qty int, pushed_at timestamptz
);
alter table public.web_shop_links enable row level security;
drop policy if exists web_shop_links_admin on public.web_shop_links;
create policy web_shop_links_admin on public.web_shop_links for all
  using (public.kc_has_role(array['admin'])) with check (public.kc_has_role(array['admin']));

insert into public.web_shop_links (variation_id, product_id, product, option, supplier_code, rule, sort) values
  (2997, 2977, 'Cimac Super Safety Kicks', 'Black · XXS', '600-047-XXS', 'cimac', 1),
  (2996, 2977, 'Cimac Super Safety Kicks', 'Black · XS', '600-047-XS', 'cimac', 2),
  (2995, 2977, 'Cimac Super Safety Kicks', 'Black · S', '600-047-S', 'cimac', 3),
  (2993, 2977, 'Cimac Super Safety Kicks', 'Black · M', '600-047-M', 'cimac', 4),
  (2992, 2977, 'Cimac Super Safety Kicks', 'Black · L', '600-047-L', 'cimac', 5),
  (2994, 2977, 'Cimac Super Safety Kicks', 'Black · XL', '600-047-XL', 'cimac', 6),
  (3003, 2977, 'Cimac Super Safety Kicks', 'Red · XXS', '600-047-RXXS', 'cimac', 7),
  (3002, 2977, 'Cimac Super Safety Kicks', 'Red · XS', '600-047-RXS', 'cimac', 8),
  (3001, 2977, 'Cimac Super Safety Kicks', 'Red · S', '600-047-RS', 'cimac', 9),
  (2999, 2977, 'Cimac Super Safety Kicks', 'Red · M', '600-047-RM', 'cimac', 10),
  (2998, 2977, 'Cimac Super Safety Kicks', 'Red · L', '600-047-RL', 'cimac', 11),
  (3000, 2977, 'Cimac Super Safety Kicks', 'Red · XL', '600-047-RXL', 'cimac', 12),
  (2974, 2973, 'Cimac PU Shin Pads', 'S (Junior)', '600-043-BLKJ', 'cimac', 13),
  (2975, 2973, 'Cimac PU Shin Pads', 'L (Senior)', '600-043-BLKS', 'cimac', 14),
  (2957, 2949, 'Cimac Boxing Gloves', 'Red · 4oz', '600-093', 'cimac', 15),
  (2958, 2949, 'Cimac Boxing Gloves', 'Red · 6oz', '600-094', 'cimac', 16),
  (2955, 2949, 'Cimac Boxing Gloves', 'Red · 10oz', '600-095', 'cimac', 17),
  (2956, 2949, 'Cimac Boxing Gloves', 'Red · 16oz', '600-098', 'cimac', 18),
  (2961, 2949, 'Cimac Boxing Gloves', 'Black · 4oz', '600-293', 'cimac', 19),
  (2962, 2949, 'Cimac Boxing Gloves', 'Black · 6oz', '600-294', 'cimac', 20),
  (2959, 2949, 'Cimac Boxing Gloves', 'Black · 10oz', '600-295', 'cimac', 21),
  (2960, 2949, 'Cimac Boxing Gloves', 'Black · 16oz', '600-298', 'cimac', 22),
  (2965, 2949, 'Cimac Boxing Gloves', 'Blue · 4oz', '600-193', 'cimac', 23),
  (2966, 2949, 'Cimac Boxing Gloves', 'Blue · 6oz', '600-194', 'cimac', 24),
  (2963, 2949, 'Cimac Boxing Gloves', 'Blue · 10oz', '600-195', 'cimac', 25),
  (2964, 2949, 'Cimac Boxing Gloves', 'Blue · 16oz', '600-198', 'cimac', 26),
  (2936, 2924, 'Adidas IBA Licensed Head Guard', 'Red · S', 'AIBAH1-RS', 'cimac', 27),
  (2934, 2924, 'Adidas IBA Licensed Head Guard', 'Red · M', 'AIBAH1-RM', 'cimac', 28),
  (2933, 2924, 'Adidas IBA Licensed Head Guard', 'Red · L', 'AIBAH1-RL', 'cimac', 29),
  (2935, 2924, 'Adidas IBA Licensed Head Guard', 'Red · XL', 'AIBAH1-RXL', 'cimac', 30),
  (2940, 2924, 'Adidas IBA Licensed Head Guard', 'Blue · S', 'AIBAH1-BS', 'cimac', 31),
  (2938, 2924, 'Adidas IBA Licensed Head Guard', 'Blue · M', 'AIBAH1-BM', 'cimac', 32),
  (2937, 2924, 'Adidas IBA Licensed Head Guard', 'Blue · L', 'AIBAH1-BL', 'cimac', 33),
  (2939, 2924, 'Adidas IBA Licensed Head Guard', 'Blue · XL', 'AIBAH1-BXL', 'cimac', 34),
  (2912, 2905, 'Adidas Pro Semi Contact Boots', 'Black · S', 'ADIKBB300-BLKS', 'cimac', 35),
  (2910, 2905, 'Adidas Pro Semi Contact Boots', 'Black · M', 'ADIKBB300-BLKM', 'cimac', 36),
  (2909, 2905, 'Adidas Pro Semi Contact Boots', 'Black · L', 'ADIKBB300-BLKL', 'cimac', 37),
  (2911, 2905, 'Adidas Pro Semi Contact Boots', 'Black · XL', 'ADIKBB300-BLKXL', 'cimac', 38),
  (2916, 2905, 'Adidas Pro Semi Contact Boots', 'Blue · S', 'ADIKBB300-BLUS', 'cimac', 39),
  (2914, 2905, 'Adidas Pro Semi Contact Boots', 'Blue · M', 'ADIKBB300-BLUM', 'cimac', 40),
  (2913, 2905, 'Adidas Pro Semi Contact Boots', 'Blue · L', 'ADIKBB300-BLUL', 'cimac', 41),
  (2915, 2905, 'Adidas Pro Semi Contact Boots', 'Blue · XL', 'ADIKBB300-BLUXL', 'cimac', 42),
  (2920, 2905, 'Adidas Pro Semi Contact Boots', 'Red · S', 'ADIKBB300-RS', 'cimac', 43),
  (2918, 2905, 'Adidas Pro Semi Contact Boots', 'Red · M', 'ADIKBB300-RM', 'cimac', 44),
  (2917, 2905, 'Adidas Pro Semi Contact Boots', 'Red · L', 'ADIKBB300-RL', 'cimac', 45),
  (2919, 2905, 'Adidas Pro Semi Contact Boots', 'Red · XL', 'ADIKBB300-RXL', 'cimac', 46),
  (2882, 2869, 'Adidas IBA Licensed Boxing Gloves', 'Red · 10oz', 'AIBAG1-R', 'cimac', 47),
  (2883, 2869, 'Adidas IBA Licensed Boxing Gloves', 'Red · 12oz', 'AIBAG1-R12', 'cimac', 48),
  (2884, 2869, 'Adidas IBA Licensed Boxing Gloves', 'Blue · 10oz', 'AIBAG1-B', 'cimac', 49),
  (2885, 2869, 'Adidas IBA Licensed Boxing Gloves', 'Blue · 12oz', 'AIBAG1-B12', 'cimac', 50),
  (2848, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'Black · 8oz', 'ADISPD250TG-B8', 'cimac', 51),
  (2843, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'Black · 10oz', 'ADISPD250TG-B10', 'cimac', 52),
  (2844, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'Black · 12oz', 'ADISPD250TG-B12', 'cimac', 53),
  (2845, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'Black · 14oz', 'ADISPD250TG-B14', 'cimac', 54),
  (2846, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'Black · 16oz', 'ADISPD250TG-B16', 'cimac', 55),
  (2847, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'Black · 18oz', 'ADISPD250TG-B18', 'cimac', 56),
  (2854, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'White · 8oz', 'ADISPD250TG-W8', 'cimac', 57),
  (2849, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'White · 10oz', 'ADISPD250TG-W10', 'cimac', 58),
  (2850, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'White · 12oz', 'ADISPD250TG-W12', 'cimac', 59),
  (2851, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'White · 14oz', 'ADISPD250TG-W14', 'cimac', 60),
  (2852, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'White · 16oz', 'ADISPD250TG-W16', 'cimac', 61),
  (2853, 2841, 'Adidas Speed Tilt 250 Boxing Gloves', 'White · 18oz', 'ADISPD250TG-W18', 'cimac', 62),
  (2802, 2801, 'Adidas Rookie Head Guard', 'S', 'ADIBH01-BLKS', 'cimac', 63),
  (2803, 2801, 'Adidas Rookie Head Guard', 'M', 'ADIBH01-BLKM', 'cimac', 64),
  (2804, 2801, 'Adidas Rookie Head Guard', 'L', 'ADIBH01-BLKL', 'cimac', 65),
  (2805, 2801, 'Adidas Rookie Head Guard', 'XL', 'ADIBH01-BLKXL', 'cimac', 66),
  (2786, 2782, 'Cimac PU Head Guard', 'Black · S', '700-005-S', 'cimac', 67),
  (2784, 2782, 'Cimac PU Head Guard', 'Black · M', '700-005-M', 'cimac', 68),
  (2783, 2782, 'Cimac PU Head Guard', 'Black · L', '700-005-L', 'cimac', 69),
  (2785, 2782, 'Cimac PU Head Guard', 'Black · XL', '700-005-XL', 'cimac', 70),
  (2790, 2782, 'Cimac PU Head Guard', 'Red · S', '700-005-RS', 'cimac', 71),
  (2788, 2782, 'Cimac PU Head Guard', 'Red · M', '700-005-RM', 'cimac', 72),
  (2787, 2782, 'Cimac PU Head Guard', 'Red · L', '700-005-RL', 'cimac', 73),
  (2789, 2782, 'Cimac PU Head Guard', 'Red · XL', '700-005-RXL', 'cimac', 74)
on conflict (variation_id) do nothing;

notify pgrst, 'reload schema';
select count(*) as website_sizes, count(s.code) as found_on_cimacs_list, count(*) filter (where s.code is null) as not_on_cimacs_list,
  count(*) filter (where s.code is null or not s.in_stock or s.qty <= 3) as will_show_out_of_stock
from public.web_shop_links w left join public.supplier_stock s on s.code = w.supplier_code;
