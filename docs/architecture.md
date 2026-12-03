# HomeBuddi: architectuuroverzicht

HomeBuddi is een persoonlijke huishoudapp. Eén gebruiker is het startpunt, maar het ontwerp ondersteunt huishoudens met meerdere leden.

## Lagen

```
┌──────────────────────────────────────────────────────────┐
│ Frontend (Next.js, later)                                │  alleen anon key
├──────────────────────────────────────────────────────────┤
│ Servicelaag  src/modules/*                               │  Zod-validatie, DomainError
│   household · rooms · assets · supplies · tasks          │
│   scheduling (engine + service) · cleaning · maintenance │
├──────────────────────────────────────────────────────────┤
│ API en auth: Supabase (PostgREST, Auth, JWT)             │  RLS op elke tabel
├──────────────────────────────────────────────────────────┤
│ PostgreSQL: schema, constraints, functies, RLS           │  8 migraties
└──────────────────────────────────────────────────────────┘
```

De recurrence-engine (`src/modules/scheduling/dates`, `recurrence`, `occurrences`, `schedule`) heeft geen database en geen UI nodig.
De servicelaag combineert hem met de database.

## Datamodel in het kort

| Concept | Tabel | Betekenis |
|---------|-------|-----------|
| Huishouden | `households`, `household_members` | eigenaar, admins, leden; één eigenaar per huishouden |
| Ruimte, toestel, verbruiksmateriaal | `rooms`, `assets`, `supplies` | referentiedata per huishouden |
| Taak | `tasks` | wat er moet gebeuren; geen datums |
| Herhaling | `task_schedules` | hoe vaak; één actief schema per taak, oude blijven als geschiedenis |
| Verschijning | `task_occurrences` | één concrete datum; herplannen maakt een nieuwe rij en bewaart de oude |
| Voltooiing | `task_completions` | onveranderlijk; datum in de tijdzone van het huishouden |
| Notificaties | `notification_preferences`, `notifications` | opslag; verzending komt later |

Elke tabel met `household_id` gebruikt samengestelde sleutels, zodat een verwijzing altijd naar hetzelfde huishouden wijst.

## Kernprincipes

1. **De database is de laatste verdediging.** RLS, constraints en samengestelde foreign keys gelden ook voor de service role.
2. **Geschiedenis is onveranderlijk.** Herplannen, vervangen en annuleren laten rijen staan. Taken met geschiedenis worden gearchiveerd, niet verwijderd.
3. **Retry is veilig.** Elke operatie die zonder bescherming dubbel zou kunnen gaan, heeft een sleutel: een client-id, een unieke index of een idempotente RPC.
4. **Datums zonder tijd.** Herhalingen werken op kalenderdatums. Alleen voltooiingsmomenten hebben een tijdstip, en die worden omgerekend naar de tijdzone van het huishouden.
5. **Eén bron van waarheid per regel.** Herhalingsregels staan in de engine en in de database. Een test vergelijkt ze.

## Testpiramide

| Laag | Aantal | Draait op | Bewijst |
|------|-------:|-----------|---------|
| Unit en engine | 85 | Node | rekenregels, validatie, foutvertaling, beveiligingscontroles |
| SQL | 59 | PostgreSQL | constraints, RLS, workflows, historiebescherming |
| Integratie | 58 | PostgreSQL + PostgREST + Supabase-client | servicelaag met echte RLS en JWT, het voorbeeldhuishouden |

Een mutatietest op de integratielaag (een bewust teruggezette fout) laat de tests falen. Zo weten we dat ze echt iets vangen.

## Ontwerpbeslissingen

| Beslissing | Documentatie |
|------------|--------------|
| Schema, RLS, migraties | [architecture-1a.md](architecture-1a.md) |
| Recurrence-engine, DST, maand-einde, schrikkeljaren | [architecture-1b.md](architecture-1b.md) |
| Servicelaag, typen, foutvertaling, integratie | [architecture-1c.md](architecture-1c.md) |
| Installatie en setup | [setup.md](setup.md) |

## Openstaande punten voor latere fasen

- Frontend (Next.js, Nederlandse interface).
- Ledenbeheer: uitnodigen, rollen wijzigen, eigendom overdragen.
- Notificaties: verzending (e-mail, push) en de dagelijkse batch die ze aanmaakt.
- Routines als eigen module (nu alleen een categorie).
- Een echt Supabase-project, gekoppeld aan de lokale migraties.
