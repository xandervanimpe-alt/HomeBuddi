# Architectuur fase 1a: database en RLS

## Testresultaat

59 geautomatiseerde databasetests, alle geslaagd op PostgreSQL 16.15.
Ze dekken registratie, RLS-isolatie per huishouden en per rol, validatie van herhalingsregels,
dubbele occurrences, idempotente voltooiing en herplanning, historiebescherming, supplies,
notificaties en het feit dat RLS op elke publieke tabel aan staat.

Niet getest: het volledige Supabase-gedrag (Auth-sessies, JWT-verificatie, de Supabase API-laag).
De lokale shim simuleert `auth.uid()` met dezelfde claim-resolutie. Controleer dit na `supabase db reset` op een echt project.

## Ontwerpbeslissingen

**Tabelrelaties met composite foreign keys.** Elke tabel met een `household_id` heeft een sleutel `(id, household_id)`.
Verwijzingen naar ouderrijen gebruiken `(parent_id, household_id)`. Daardoor kan een taak nooit naar een kamer van een
ander huishouden wijzen, ook niet via de service role. De database controleert dit zelf.

**Taakdefinitie gescheiden van planning.** `tasks` bevat wat er moet gebeuren. `task_schedules` bevat hoe vaak.
`task_occurrences` bevat elke concrete datum. Een taak kan een kamer én een asset hebben, of geen van beide.

**Eén actief schema per taak, oude schema's blijven bestaan.** Een nieuwe herhalingsregel sluit de oude af
(`ended_at`) en maakt een nieuwe aan. Een partiële unieke index garandeert één actief schema per taak.
Occurrences verwijzen naar het schema waarmee ze zijn gegenereerd.

**Herhalingsregels als data, niet als code.** Elke regel is `interval_count` × `interval_unit`, optioneel met
`weekdays` (meerdere dagen per week) of `day_of_month`. Daarmee vallen alle gevraagde frequenties onder één model:
dagelijks = 1 dag, tweewekelijks = 2 weken, elke 3 of 6 maanden = 3 of 6 maanden, jaarlijks = 1 jaar.
Afgeleid van de scheduling-module (volgende stap) mag er geen extra logica in het schema zitten.
Aanvullende constraints houden de combinaties geldig: `weekdays` alleen bij weken, `day_of_month` alleen bij maanden of jaren,
en `AFTER_COMPLETION` zonder kalendervelden.

**Dubbele occurrences worden op drie niveaus voorkomen.**
1. Een unieke index op `(task_id, due_date)` voor actieve occurrences: er staat nooit twee keer dezelfde taak op dezelfde dag.
2. Een unieke index op `(schedule_id, original_due_date)`: een schema genereert elke oorspronkelijke datum maximaal één keer,
   ook na herplanning en bij herhaalde generatie.
3. Een `complete_occurrence` en `reschedule_occurrence` die bij herhaling het bestaande resultaat teruggeven.

**Herplannen bewaart de geschiedenis.** Het oude occurrence krijgt status `rescheduled` en blijft staan.
Het nieuwe krijgt `rescheduled_from_id` en behoudt `original_due_date`. Zo blijft zichtbaar wat er oorspronkelijk stond.
De unieke index op de oorspronkelijke datum sluit het oude record uit (status `rescheduled`), zodat het nieuwe record dezelfde
oorspronkelijke datum mag hebben.

**Voltooiing is onveranderlijk.** `task_completions` heeft geen UPDATE- of DELETE-policy voor clients.
Een voltooiing hoort bij één occurrence (uniek) of is ad hoc (`occurrence_id` leeg).
`completed_on` wordt berekend in de tijdzone van het huishouden op het moment van voltooien, niet in UTC.
Dat is nodig voor interval-herhalingen. Een voltooiing kan op elk moment worden geregistreerd, ook te laat.

**Verwijderregels.** Geschiedenis wordt beschermd met `ON DELETE RESTRICT`: een taak met occurrences of voltooiingen
kan niet hard worden verwijderd, alleen gearchiveerd (`archived_at`). Een kamer of asset verwijderen ontkoppelt
gekoppelde taken (`SET NULL` op alleen de kolom `room_id`/`asset_id`), zodat de taak zelf blijft bestaan.
Een huishouden verwijderen cascadeert alles, want dat is de bedoeling.

**Rollen.** `owner` > `admin` > `member`. Eén eigenaar per huishouden, afgedwongen door een partiële unieke index.
Eigenaars verwijderen huishoudens. Admins beheren ruimtes, assets, supplies en de huishoudinstellingen.
Leden werken met taken en occurrences. Wijzigingen aan het ledenbestand zijn in fase 1 niet via de client mogelijk.

**Registratie.** Een trigger op `auth.users` maakt bij elke nieuwe gebruiker een profiel en een huishouden met die gebruiker als
eigenaar. Naam uit metadata (`household_name`), anders "Mijn huis". `create_household()` is de client-functie voor later,
ook idempotent via `p_request_id`.

**Tijdzone.** Elk huishouden heeft een IANA-tijdzone, standaard `Europe/Brussels`. Een trigger controleert die tegen
`pg_timezone_names`, zodat ongeldige waarden niet kunnen worden opgeslagen.

**Notificaties.** Opslag van voorkeuren en meldingen, geen verzending. Meldingen worden alleen door de service role aangemaakt.
Een unieke index per gebruiker, occurrence en type voorkomt dubbele meldingen.

## Beperkingen en open punten

- **Status "overdue" wordt niet opgeslagen.** Het is af te leiden uit `status = 'scheduled'` met `due_date < vandaag`
  in de tijdzone van het huishouden. Opslaan zou een dagelijkse batch vereisen.
- **Schema-consistentie en occurrences.** De database dwingt niet af dat een occurrence met status `completed`
  altijd een voltooiing heeft. Dat doet `complete_occurrence()`. Een trigger kan dit later afdwingen.
- **Eén eigenaar.** Overdracht van eigendom vraagt een aparte functie. Die hoort bij het ledenbeheer.
- **Geen `DELETE` op occurrences en schema's voor clients.** Annuleren gebeurt via status `cancelled`.
- **Tijdzone van voltooiing.** `completed_on` wordt vastgelegd op het moment van voltooien. Verandert de tijdzone van het huishouden
  later, dan blijven oude waarden staan. Dat is bewust.
- **`ON DELETE SET NULL (kolom)`** vereist PostgreSQL 15 of nieuwer. Supabase levert dat.
- **Supabase-types.** De TypeScript-types worden in stap (c) gegenereerd met `supabase gen types`, zodat ze overeenkomen met dit schema.

## Volgende stap

Stap (b): de recurrence-engine als zuivere TypeScript-module, met tests voor alle gevraagde gevallen (schrikkeljaren,
maand-einde, zomertijd, te late voltooiing, dubbele generatie). Die module hoeft de database niet te raken.

## Schrijfregels voor occurrences, completions en schema's (migratie 0009)

RLS bepaalt wie een rij mag zien en wijzigen, maar niet welke wijzigingen geldig zijn. Daarom staat er bovenop RLS een trigger:

| Tabel | Directe schrijfactie door een client | Via de workflow |
|-------|--------------------------------------|-----------------|
| `task_occurrences` | status of datums wijzigen, of een nieuwe rij met een andere status dan `scheduled` | `complete_occurrence`, `reschedule_occurrence`, `cancel_occurrence` |
| `task_completions` | rechtstreeks invoegen | `complete_occurrence` |
| `task_schedules` | invoegen of wijzigen | `replace_task_schedule` |

De triggers gelden voor elke rol, ook de service role. Een workflow-functie zet `homebuddi.workflow = 'on'` voor haar transactie. Clients kunnen die variabele niet zetten, omdat PostgREST alleen functies in `public` aanbiedt en geen enkele daarvan de variabele zet behalve de workflow-functies. Een vervangen schema blijft onveranderlijk, ook voor de workflow.
