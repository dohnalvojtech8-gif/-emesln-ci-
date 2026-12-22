# Nasazení

## Supabase

1. Migrace z `supabase/migrations` spustit v pořadí podle názvu.
2. **Authentication → URL Configuration:** Site URL nastavit na adresu aplikace a mezi Redirect URLs
   přidat `https://<adresa>/**`, jinak nefungují odkazy z ověřovacích e-mailů a pozvánek.
3. **Authentication → Emails:** nastavit vlastní SMTP. Vestavěné odesílání je jen na zkoušku a cizím
   adresám e-maily nedoručí, takže by si ostatní členové nemohli ověřit účet.
4. **Authentication → Providers → Email:** nejkratší heslo 10 znaků, ověření e-mailu zapnuté.

## Render

`render.yaml` popisuje statický web. Ručně se zadají dvě hodnoty z nastavení projektu Supabase:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (veřejný klíč; tajný klíč `secret` do aplikace nikdy nepatří)
