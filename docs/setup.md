# Installatie en setup

Deze handleiding brengt je van een lege map naar een werkende lokale omgeving, met een voorbeeldhuishouden en alle tests.

## 1. Vereisten

| Wat | Waarvoor | Versie |
|-----|----------|--------|
| Node.js | servicelaag, tests (Supabase-client vereist native WebSocket) | 22 of nieuwer |
| PostgreSQL | SQL-tests, integratietests | 15 of nieuwer (getest met 16) |
| PostgREST | integratietests (API-laag) | 12 of nieuwer (getest met 16.6) |
| Docker | `supabase start` (lokale Supabase-stack) | recente versie |
| Supabase CLI | typen genereren, lokale stack | recente versie |

Alleen Node en PostgreSQL zijn nodig om de tests te draaien. Docker en de Supabase CLI heb je nodig voor de volledige lokale stack.

## 2. Project installeren en testen

```bash
npm install
npm run typecheck                 # strikte TypeScript-controle
npm test                          # 85 unittests (engine, validatie, foutvertaling, beveiliging)
```

Databasetests (vereist PostgreSQL, bereikbaar op `PGHOST`):

```bash
PGHOST=localhost npm run test:db  # 59 SQL-tests: schema, constraints, RLS, workflows
```

Integratietests (vereist PostgreSQL en de PostgREST-binary):

```bash
export PGHOST=localhost
export POSTGREST_BIN=/pad/naar/postgrest
npm run test:integration          # 58 tests: servicelaag tegen echte RLS, inclusief het voorbeeldhuishouden
```

Alles in één keer: `npm run test:all` (zelfde omgevingsvariabelen).

## 3. Lokale Supabase-stack (met Docker)

```bash
supabase start                    # start Postgres, Auth, PostgREST, Studio op lokale poorten
supabase db reset                 # past alle migraties toe, daarna de seed (supabase/seed.sql)
```

De Studio is daarna bereikbaar op http://127.0.0.1:54323. De API-URL en anon key zijn te vinden met `supabase status`.

Typen opnieuw genereren na een schemawijziging:

```bash
supabase gen types typescript --local --schema public > src/lib/db/database.types.ts
```

Let op: het bestand bevat een kopregel met uitleg. Behoud die of zet hem terug na het genereren.

## 4. Voorbeeldhuishouden (seed)

De seed maakt het huishouden "Gezin Peeters" aan: 8 ruimtes, 5 toestellen, 8 verbruiksmaterialen en 15 taken met herhalingen,
waaronder een Belgische context (gemeentelijk afval, gasketel, rookmelders).

Hoe het werkt:

- De seed zoekt het account `gezin.peeters@example.be`.
- Bestaat het niet, dan maakt de seed een minimaal gebruikersrecord aan (alleen lokaal bruikbaar).
- Bestaat het wel, dan koppelt de seed de voorbeelddata aan het huishouden van dat account.
- Hij is idempotent: opnieuw draaien verandert niets.

Wil je met dit voorbeeld inloggen in de app, maak dan eerst een account met dat e-mailadres aan, en draai daarna de seed.

Dev-only: de seed hoort niet op een productieproject. `supabase db push` pusht alleen migraties, niet de seed.

## 5. Een echt Supabase-project

1. Maak een project aan op supabase.com (regio: Europe West, voor de latentie in België).
2. Koppel het lokale project:
   ```bash
   supabase link --project-ref <jouw-project-ref>
   supabase db push              # past alleen de migraties toe, niet de seed
   ```
3. Stel in het dashboard Authentication in:
   - e-mailbevestiging aan (productie),
   - de Site URL en redirect-URL's van de app,
   - de tijdzone of locale is in de app zelf, niet in Supabase.
4. Gebruik in de app alleen de **anon key** en de project-URL. Zet de service role key nooit in client-code of in een `NEXT_PUBLIC_`-variabele.

## 6. Omgevingsvariabelen

Kopieer `.env.example` naar `.env.local`:

| Variabele | Waar | Doel |
|-----------|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | browser en server | API-adres |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser en server | publieke sleutel, beveiligd door RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | nergens in fase 1 | alleen voor toekomstige serverjobs, nooit in de browser |

## 7. Veelvoorkomende problemen

| Probleem | Oorzaak en oplossing |
|----------|----------------------|
| `PostgREST not found` bij integratietests | Zet `POSTGREST_BIN` naar het volledige pad van de binary. |
| `connection refused` op PostgreSQL | Start de server, controleer `PGHOST`, `PGPORT`, en of de server TCP op localhost luistert. |
| `Seed: account ... has no household` | Het account bestaat zonder huishouden. Log één keer in via de app; de registratie maakt dan het huishouden aan. |
| Tests falen na een migratie-wijziging | Regenereer de typen en draai `npm run test:all`. |
| `FORBIDDEN` (42501) in de app | Row level security weigert de actie. Controleer of de gebruiker lid is van het huishouden en de juiste rol heeft. |
