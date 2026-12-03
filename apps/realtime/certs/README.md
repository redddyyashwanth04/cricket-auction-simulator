# Supabase database CA

Download `prod-ca-2021.crt` from:

`Supabase Dashboard → Project → Database → Settings → SSL Configuration`

Save it in this directory as:

```text
prod-ca-2021.crt
```

The production backend uses this certificate to verify both Supabase's
certificate chain and database hostname. Do not disable certificate validation.
