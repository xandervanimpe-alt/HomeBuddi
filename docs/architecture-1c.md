# Architectuur fase 1c: servicelaag, typen en integratie

## Testresultaat

| Laag | Tests | Resultaat |
|------|-------|-----------|
| TypeScript typecheck (strict) | — | schoon |
| Unittests (engine, validatie, foutvertaling, beveiligingsregels) | 84 | geslaagd |
| SQL-tests (schema, constraints, RLS, workflows) | 59 | geslaagd |
| Integratietests (servicelaag via PostgREST en de Supabase-client) | 50 | geslaagd, twee runs stabiel |

Mutatietests op de integratielaag: een bewust teruggezette planner-fout laat de integratietests falen.

## Wat is er gebouwd

**Typen uit het schema.** `src/lib/db/database.types.ts` is gegenereerd met `supabase gen types typescript`, niet met de hand.
De services gebruiken alleen typed kolomnamen en RPC-namen. Na elke migratie opnieuw genereren.

**Typed client per aanroeper.** `createHomebuddiClient` maakt een client met de anon key en het token van de gebruiker.
De service role key komt nergens in de code voor. Een statische test controleert dat.

**Foutvertaling op één plek.** `mapDbError` zet SQLSTATE-codes om in een beperkt aantal domeinfouten:
`FORBIDDEN` (RLS), `NOT_FOUND`, `CONFLICT` (uniek), `VALIDATION` (FK of check), `INVALID_STATE`, `UNAUTHENTICATED`.
Callers kijken naar `code`, nooit naar Postgres-teksten.

**Zod-validatie aan elke grens.** Elke service parseert zijn invoer voordat er iets naar de database gaat.
De regels voor herhalingen zijn dezelfde als de CHECK-constraints in de database.

**Retry-veiligheid per operatie.**
- `createHousehold`: met `requestId`. Een retry geeft hetzelfde huishouden terug.
- `createTask`: met een client-gegenereerde `id`. Een retry geeft dezelfde taak terug.
- `setTaskSchedule`: atomair in de database via `replace_task_schedule` (migratie 8). Het oude schema wordt afgesloten en het nieuwe aangemaakt in één transactie.
- `completeOccurrence`: één voltooiing per occurrence (uniek). Een tweede aanroep geeft dezelfde id terug.
- `rescheduleOccurrence`: een tweede aanroep geeft het vervangende occurrence terug.
- `generateOccurrences`: de planner en de unieke indexen voorkomen duplicaten. Een tweede run maakt niets nieuws.

**Servicelaag combineert engine en database.** Alleen `scheduling/service.ts` gebruikt beide. De engine beslist wat er
moet bestaan, de database zorgt dat het consistent blijft. Testen kunnen de klok injecteren (`now`).

**Cleaning en maintenance zijn dunne lagen bovenop taken.** Ze zetten de categorie en filteren. Maintenance vereist
een toestel of een ruimte.

## Gevonden en gerepareerde fout

De integratietests vonden een echte fout in de planner. Na het vervangen van een herhalingsregel kon een datum die de gebruiker
had geannuleerd onder het nieuwe schema weer verschijnen. Oorzaak: de duplicaatcontrole keek alleen naar de oorspronkelijke
datum binnen hetzelfde schema.

Oplossing: een datum die geannuleerd of verplaatst is, wordt geblokkeerd voor de hele taak, onder elk schema.
Er is een unit-test voor en een integratietest. Teruggezet, falen beide.

## Beslissingen

- **RPC voor atomaire mutaties.** Schema-vervanging en voltooiing zijn databasefuncties. Dat geeft atomaire
  transacties en retry-veiligheid zonder dat de client meerdere calls moet coördineren.
- **Geen RPC voor elke mutatie.** Eenvoudige updates gaan direct via de tabel, met RLS als beveiliging.
- **Overdue is afgeleid.** `listOverdueOccurrences` berekent "vandaag" in de tijdzone van het huishouden.
- **Gedeelde verwachtingen tussen engine en database.** De cross-checks in de integratielaag bewaken dat beide gelijk blijven.
- **Conflicten worden gerapporteerd, niet overschreven.** Als een nieuw schema een datum wil die een open occurrence bezet, krijgt de gebruiker die terug.

## Beperkingen en openstaande punten

- **Geen echt Supabase-project.** De tests draaien tegen lokaal PostgreSQL met een nagemaakte `auth`-laag en PostgREST.
  Auth-sessies, e-mailbevestiging en de Supabase-dashboard-instellingen moet je op een echt project controleren.
  Ik kan geen account aanmaken en heb geen toegang tot jouw Supabase-project.
- **Generator en nullable parameters.** De Supabase CLI typeert nullable SQL-parameters als verplicht. De service geeft `NULL`
  expliciet mee via een helper, met commentaar in de code.
- **Taak en planning zijn twee stappen.** Een taak aanmaken en een schema zetten zijn aparte aanroepen. Dat is bewust:
  de taak blijft geldig als het schema later mislukt, en beide aanroepen zijn retry-veilig.
- **Een geannuleerde AFTER_COMPLETION-taak stopt de cyclus.** Zonder voltooiing is er geen nieuwe datum om vanaf te tellen.
  Een nieuwe planning vraagt de gebruiker expliciet.
- **Open occurrences van een vervangen schema blijven staan.** Ze worden niet automatisch gesloten. De gebruiker beslist.
- **Ledenbeheer ontbreekt.** Leden toevoegen, rollen wijzigen en eigendom overdragen zijn niet in fase 1. In de tests worden leden
  als fixture toegevoegd.
- **Routines** hebben een categorie maar geen eigen module. Dat komt in de frontend-fase.
- **Notificaties** hebben tabellen maar geen service. Verzending hoort bij een latere fase.
- **Next.js** is nog niet opgezet. De servicelaag is framework-onafhankelijk.

## Volgende stap

Stap (d): seed-data voor een Belgisch voorbeeldhuishouden, en de setup-instructies. Daarna de documentatie
voor het volledige project. Wil je een echt Supabase-project, dan heb ik daar je hulp bij nodig om het aan te maken en te koppelen.
