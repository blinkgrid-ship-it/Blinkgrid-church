begin;

do $$
begin
  if (select count(*) from church.bible_verses where edition_code = 'kjv') <> 31102
     or (select count(*) from public.church_daily_books('kjv')) <> 66 then
    raise exception 'The hosted KJV is incomplete';
  end if;
end;
$$;

-- Lock church rows before changing the texts, as the staff save endpoint does.
with candidates as materialized (
  select c.id, t.attribution
  from church.churches c
  join church.daily_texts t on t.church_id = c.id
  where t.language = 'en' and t.edition_code = 'bolls-kjv'
  order by c.id
  for update of c
), switched as (
  update church.daily_texts t
  set edition_code = 'kjv',
      attribution = case when t.attribution = '{}'::jsonb or t.attribution::text ilike '%bolls.life%'
        then '{"en":"King James Version (1769). Text from eBible.org and CrossWire."}'::jsonb
        else t.attribution
      end
  from candidates c
  where t.church_id = c.id and t.language = 'en' and t.edition_code = 'bolls-kjv'
  returning t.church_id, c.attribution as previous_attribution
), touched as (
  update church.churches c
  set version = c.version + 1, updated_at = now(), updated_by = null, updated_by_name = 'KJV rollout'
  from switched s where s.church_id = c.id
  returning c.id, s.previous_attribution
)
insert into church.audit_log (church_id, action, subject_type, subject_id, detail)
select id, 'church.text.set', 'church', id::text,
       jsonb_build_object('language', 'en', 'editionCode', 'kjv', 'previousEditionCode', 'bolls-kjv',
                          'previousAttribution', previous_attribution)
from touched;

commit;
