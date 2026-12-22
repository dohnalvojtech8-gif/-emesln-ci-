# Zálohy a obnova

## Co běží samo

Každou noc ve 2:17 UTC uloží databáze otisk všech tabulek aplikace do `private.backups` a drží ho 14 dní.
Přes aplikaci se k zálohám nikdo nedostane, ani správce domácnosti. Pracuje s nimi jen vlastník projektu
Supabase v **SQL Editoru**.

```sql
-- Jaké zálohy existují
select id, made_at, pg_size_pretty(pg_column_size(tables)::bigint) from private.backups order by id desc;

-- Záloha hned teď, třeba před větší změnou
select private.make_backup();

-- Doplní jen to, co od zálohy zmizelo. Novější záznamy a úpravy zůstanou.
select private.restore_backup(12);

-- Vrátí data přesně do stavu zálohy. Všechno novější se ztratí, proto nejdřív udělejte zálohu současného stavu.
select private.restore_backup(12, true);
```

Obnova proběhne celá, nebo vůbec. Nikoho neupozorní a nic nepřepočítá. Účty zrušené po záloze se nevrátí.

## Co v denní záloze není

- **Soubory** (fotky, účtenky, nahrávky). Zálohuje se jen jejich seznam. Soubor smazaný v aplikaci je pryč.
- **Přihlašovací účty.** Drží je Supabase.
- **Ochrana před ztrátou celého projektu.** Záloha leží ve stejné databázi. Proto je potřeba ještě kopie jinde.

## Kopie mimo Supabase

Jednou za měsíc nebo před většími zásahy z počítače, kde je Supabase CLI a Docker:

```bash
supabase link --project-ref <ref projektu>
supabase db dump -f schema.sql
supabase db dump --data-only --use-copy -f data.sql
```

Obě kopie obsahují soukromé finance všech členů. Patří na šifrovaný disk, nikdy do repozitáře ani do sdílené složky.
Placený tarif Supabase má navíc vlastní denní zálohy celé databáze.

## Vlastní data každého člena

V **Nastavení → Moje data** si každý člen stáhne balíček se svými osobními a společnými záznamy, zprávami a soubory.
Osobní data ostatních členů v něm nejsou, ani když mu je sdílejí.
