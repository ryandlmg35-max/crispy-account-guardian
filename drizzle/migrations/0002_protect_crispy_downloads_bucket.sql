CREATE POLICY "service_role_manage_crispy_downloads"
ON storage.objects
FOR ALL
TO service_role
USING (bucket_id = 'crispy-downloads')
WITH CHECK (bucket_id = 'crispy-downloads');