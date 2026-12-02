insert into church.bible_editions (code, name, language_tag, source, source_url, licence, permission_status, permission_note)
values (
  'kjv', '{"en":"King James Version"}', 'en', 'originalscript',
  'https://ebible.org/find/show.php?id=eng-kjv2006',
  'Public domain outside the United Kingdom', 'public-domain',
  'eBible.org and CrossWire edition eng-kjv2006, standardized 1769 text. UK Crown rights apply.'
)
on conflict (code) do nothing;

create or replace function public.church_kjv_books()
returns table(slug text, name text, chapters integer)
language sql stable security definer
set search_path = ''
as $$
  select b.slug, b.names ->> 'en', max(v.chapter)::integer
  from core.books b
  join church.bible_verses v on v.book = b.id
  join church.bible_editions e on e.code = v.edition_code
  where e.code = 'kjv' and e.permission_status = 'public-domain'
  group by b.id, b.slug, b.names, b.sort_order
  order by b.sort_order;
$$;

create or replace function public.church_kjv_chapter(book_slug text, chapter_number integer)
returns table(verse integer, text text)
language sql stable security definer
set search_path = ''
as $$
  select v.verse::integer, v.body
  from church.bible_verses v
  join core.books b on b.id = v.book
  join church.bible_editions e on e.code = v.edition_code
  where e.code = 'kjv' and e.permission_status = 'public-domain'
    and b.slug = book_slug and v.chapter = chapter_number
  order by v.verse;
$$;

revoke all on function public.church_kjv_books() from public;
revoke all on function public.church_kjv_chapter(text, integer) from public;
grant execute on function public.church_kjv_books() to anon, authenticated;
grant execute on function public.church_kjv_chapter(text, integer) to anon, authenticated;
