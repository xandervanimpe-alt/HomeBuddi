# HomeBuddi

Persoonlijke huishoudapp (Next.js, TypeScript, Supabase, PostgreSQL). Deze repository bevat de backend-fundering:
het databaseschema met RLS, de recurrence-engine, de servicelaag en een voorbeeldhuishouden.
De frontend komt in een latere fase.

## Snel starten

```bash
npm install
npm run typecheck
npm test                                      # 85 unittests
PGHOST=localhost npm run test:db              # 59 SQL-tests
PGHOST=localhost POSTGREST_BIN=/pad/postgrest npm run test:integration   # 58 integratietests
```

Volledige setup, met Supabase en het voorbeeldhuishouden: zie [docs/setup.md](docs/setup.md).

## Documentatie

- [docs/architecture.md](docs/architecture.md): overzicht van de lagen, het datamodel en de principes
- [docs/setup.md](docs/setup.md): installatie, lokale Supabase, seed, een echt project
- [docs/architecture-1a.md](docs/architecture-1a.md): database en RLS
- [docs/architecture-1b.md](docs/architecture-1b.md): recurrence-engine
- [docs/architecture-1c.md](docs/architecture-1c.md): servicelaag en integratie

## Structuur

```
supabase/
  config.toml                 lokale Supabase-stack (seed na db reset)
  migrations/                 8 migraties, in volgorde
  seed.sql                    voorbeeldhuishouden "Gezin Peeters" (dev only, idempotent)
  tests/                      shim voor lokale tests, SQL-tests
src/
  lib/db/                     typen, client, foutvertaling
  modules/                    servicelaag per domein, plus scheduling-engine
tests/
  unit/                       geen database
  scheduling/                 engine-tests
  integration/                servicelaag tegen PostgREST en de Supabase-client
scripts/                      setup-db, test-db, test-integration
docs/                         architectuur en setup
```

## Beveiliging

- Alleen de anon key gaat naar de browser. Row level security bepaalt wat een gebruiker mag zien en wijzigen.
- De service role key komt nergens in de code voor. Een statische test controleert dat.
- De seed is dev-only. Een productieproject krijgt alleen migraties.
