insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media','site-media',true, 5242880, array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict (id) do update set public=true, file_size_limit=5242880;
drop policy if exists site_media_write_admin on storage.objects;
create policy site_media_write_admin on storage.objects for all
  using (bucket_id='site-media' and public.is_admin_or_pastor())
  with check (bucket_id='site-media' and public.is_admin_or_pastor());
drop policy if exists site_media_read_public on storage.objects;
create policy site_media_read_public on storage.objects for select
  using (bucket_id='site-media');
