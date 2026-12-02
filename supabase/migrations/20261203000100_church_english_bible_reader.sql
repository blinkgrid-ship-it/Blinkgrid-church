create or replace function public.church_daily_books(edition text)
returns table(slug text, name text, chapters integer[])
language sql stable security definer
set search_path = ''
as $$
  select b.slug, b.names ->> 'en', array_agg(distinct v.chapter::integer order by v.chapter::integer)
  from church.bible_editions e
  join church.bible_verses v on v.edition_code = e.code
  join core.books b on b.id = v.book
  where e.code = edition and e.source = 'originalscript'
    and split_part(e.language_tag, '-', 1) = 'en'
    and (e.permission_status = 'public-domain' or
         (e.permission_status = 'permission-granted' and (e.permission_expires is null or e.permission_expires >= current_date)))
    and v.chapter > 0 and v.verse > 0
  group by b.id, b.slug, b.names, b.sort_order
  order by b.sort_order;
$$;

create or replace function public.church_daily_chapter(edition text, book_slug text, chapter_number integer)
returns table(verse integer, text text, edition_name text, source_url text)
language sql stable security definer
set search_path = ''
as $$
  select v.verse::integer, v.body, coalesce(e.name ->> 'en', e.code), e.source_url
  from church.bible_editions e
  join church.bible_verses v on v.edition_code = e.code
  join core.books b on b.id = v.book
  where e.code = edition and e.source = 'originalscript'
    and split_part(e.language_tag, '-', 1) = 'en'
    and (e.permission_status = 'public-domain' or
         (e.permission_status = 'permission-granted' and (e.permission_expires is null or e.permission_expires >= current_date)))
    and b.slug = book_slug and v.chapter = chapter_number and v.chapter > 0 and v.verse > 0
  order by v.verse;
$$;

revoke all on function public.church_daily_books(text) from public;
revoke all on function public.church_daily_chapter(text, text, integer) from public;
grant execute on function public.church_daily_books(text) to anon, authenticated;
grant execute on function public.church_daily_chapter(text, text, integer) to anon, authenticated;
