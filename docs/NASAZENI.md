# Nasazení

## Supabase

1. Migrace z `supabase/migrations` spustit v pořadí podle názvu. V ostrém projektu už proběhly všechny do
   `20261222210000_dokonceni`, proto se jejich soubory nemění a každá další úprava databáze patří do nové migrace.
2. **Authentication → URL Configuration:** Site URL nastavit na adresu aplikace a mezi Redirect URLs
   přidat `https://<adresa>/**`, jinak nefungují odkazy z ověřovacích e-mailů a pozvánek.
3. **Authentication → Emails:** nastavit vlastní SMTP. Vestavěné odesílání je jen na zkoušku a cizím
   adresám e-maily nedoručí, takže by si ostatní členové nemohli ověřit účet. Pro jednu domácnost stačí Gmail:
   host `smtp.gmail.com`, port `465`, uživatel i odesílatel vlastní adresa Gmail, heslo vytvořené jako
   [heslo aplikace](https://myaccount.google.com/apppasswords). Účet Google k tomu potřebuje dvoufázové ověření.
4. **Authentication → Providers → Email:** nejkratší heslo 10 znaků, ověření e-mailu zapnuté.
5. **Oznámení do telefonu:** nasadit funkci a říct databázi její adresu. Klíče si funkce vytvoří sama při prvním
   spuštění a uloží je do databáze, nikam se neopisují.

   ```bash
   supabase functions deploy push --no-verify-jwt --project-ref <ref projektu>
   ```

   ```sql
   update private.push_setup set url = 'https://<ref projektu>.supabase.co/functions/v1/push';
   ```

6. **Database → Extensions:** zkontrolovat, že jsou zapnuté `pg_cron` a `pg_net`. Migrace je zapíná sama.
   `pg_cron` spouští připomínky, opakované platby a noční zálohu, `pg_net` volá funkci s oznámeními.
   Naplánované úlohy vypíše `select jobname, schedule from cron.job;`

## Render

Web běží na https://nas-domov-49uq.onrender.com (Blueprint `nas-domov`, statický web `nas-domov-49uq`) a po každé změně
ve větvi se sestaví znovu. Změny v samotném `render.yaml` se musí v Blueprintu potvrdit ručně.

`render.yaml` popisuje statický web. Ručně se zadají dvě hodnoty z nastavení projektu Supabase:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (veřejný klíč; tajný klíč `secret` do aplikace nikdy nepatří)

## Kontrola po nasazení

1. Zaregistrovat se, otevřít odkaz z e-mailu a založit domácnost.
2. Pozvat druhého člena a na jeho telefonu ověřit, že soukromý výdaj prvního nevidí.
3. V telefonu přidat aplikaci na plochu a v **Nastavení → Upozornění** zapnout oznámení. Na iPhonu fungují jen z plochy, ne z okna Safari.
4. Zavřít aplikaci a nechat si druhým členem poslat zprávu. Oznámení má přijít do několika sekund.
5. Vyfotit produkt v nákupu a nahrát účtenku.
6. Druhý den ověřit první zálohu, viz [ZALOHY.md](ZALOHY.md).
