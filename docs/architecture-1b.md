# Architectuur fase 1b: recurrence-engine

## Testresultaat

67 unittests, alle geslaagd, drie runs achter elkaar stabiel.
Typecontrole (`tsc --noEmit`) schoon. Databasetests uit fase 1a blijven groen (59/59).

Mutatietests: bewust fouten ingebracht om te zien of de tests ze vangen.
- Geen maand-clamping: 8 tests falen.
- Geen duplicaatcontrole: 3 tests falen.
- Completion-datum in UTC in plaats van de huishoudtijdzone: 4 tests falen.

De tests draaien zonder database en zonder UI. De module importeert alleen `luxon` en `zod`.

## Ontwerp

**Datums zonder tijd.** Alle herhalingsberekeningen werken op `LocalDate` (`YYYY-MM-DD`). Zomertijd kan een vervaldatum
daardoor niet verschuiven. Alleen een voltooiingsmoment heeft een tijdstip, en dat wordt in de tijdzone van het huishouden omgerekend.

**Eén model voor alle frequenties.** Een regel is `intervalCount × intervalUnit`, met optioneel `weekdays` of `dayOfMonth`.
Dagelijks, meerdere dagen per week, wekelijks, tweewekelijks, maandelijks, elke 3 of 6 maanden, jaarlijks en
eigen intervallen vallen onder dezelfde code. Dezelfde regels staan als CHECK-constraints in de database, zodat een
ongeldige regel op beide plaatsen wordt afgewezen.

**Twee modi.**
- `FIXED`: de datums volgen de kalender, ongeacht wanneer de taak is gedaan. Een te late voltooiing schuift de kalender niet.
- `AFTER_COMPLETION`: de volgende datum telt vanaf de werkelijke voltooiingsdatum. Een taak die drie maanden later is gedaan,
  krijgt drie maanden vanaf die datum.

**Maand- en jaarregels worden niet afgeleid van de vorige datum.** Elke datum wordt berekend vanaf de startdatum: maand `k`
krijgt dag `min(dag, laatste dag van die maand)`. Daardoor "herstelt" een taak op dag 31 zich na februari
(31 januari, 28 februari, 31 maart), in plaats van te verschuiven naar de 28e.

**Uitzondering: AFTER_COMPLETION drift bewust.** Daar telt elke stap vanaf de vorige voltooiing. Een taak op 31 januari die
op 28 februari wordt gedaan, komt op 28 maart. Dat is wat "na voltooiing" betekent. Documenteer dit in de UI.

**Schrikkeldagen.** Een jaarlijkse taak op 29 februari valt op 28 februari in niet-schrikkeljaren en blijft op 29 februari in
schrikkeljaren. Dat is de clamp-regel, niet een aparte uitzondering.

**Duplicaten.** `planFixedGeneration` gebruikt dezelfde twee sleutels als de database:
1. Een datum die een schema al eens heeft gegenereerd (`originalDueDate`), in welke status dan ook, wordt nooit opnieuw gegenereerd.
   Dat geldt dus ook voor herplande en geannuleerde datums.
2. Een datum die al door een levende occurrence van dezelfde taak wordt ingenomen, wordt als conflict gerapporteerd en niet aangemaakt.

Een tweede run over het resultaat van de eerste run maakt niets nieuws aan (idempotent).

**Voltooien en herplannen zijn pure plannen.** `planCompletion` en `planReschedule` berekenen alleen wat er moet gebeuren.
Het schrijven gebeurt in de database met `complete_occurrence()` en `reschedule_occurrence()` uit fase 1a. Die
functies zijn atomair en retry-safe. De twee lagen moeten dezelfde regels volgen; de tests in beide fasen dekken dat af.

**Validatie met Zod.** `parseSchedule` controleert dezelfde combinaties als de database en weigert ongeldige datums
zoals 30 februari.

## Beperkingen

- **Zoeken naar de volgende datum** loopt in vensters van twee jaar tot het einde van het schema of tot 2300. Voor een schema zonder einddatum
  en zonder enige occurrence vindt de zoekactie dus niets als de regel nooit matcht. In de praktijk matcht elke geldige regel.
- **Tijdzones** worden door `luxon` afgehandeld. Die bibliotheek gebruikt de IANA-database van de runtime. Op een server met een verouderde
  tzdata kan een wijziging van de zomertijdregels afwijken. Houd Node en tzdata up-to-date.
- **Geen herhaling per uur of minuut.** De gevraagde frequenties beginnen bij een dag. Uurlijkse taken zijn niet nodig voor huishoudtaken.
- **Geen automatische generatie-batch.** Deze module berekent wat er moet komen. Een job die dat periodiek uitvoert, hoort bij de backend-service in stap (c).
- **Geen overdue-opslag.** Te late occurrences worden afgeleid met `isOverdue` in de tijdzone van het huishouden.

## Volgende stap

Stap (c): de service-functies die deze module en de database samen gebruiken, de Supabase-types, en Zod-validatie
op de grens. Die stap kan pas beginnen nadat de TypeScript-types uit het schema zijn gegenereerd, zodat de compiler de
kolomnamen controleert.
