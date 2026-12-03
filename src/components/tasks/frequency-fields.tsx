"use client";

import { useState } from "react";
import {
  defaultFrequency,
  type FrequencyChoice,
  type FrequencyMode,
  type FrequencyUnit,
} from "@/lib/frequency";

interface FrequencyFieldsProps {
  initial?: FrequencyChoice;
  /** When a task already has a schedule, "no repeat" is not offered: schedules are replaced, not removed. */
  allowNone: boolean;
}

const modeLabels: Record<FrequencyMode, string> = {
  none: "Geen herhaling",
  fixed: "Vast schema",
  after: "Na voltooiing",
};

const unitLabels: Record<FrequencyUnit, [string, string]> = {
  day: ["dag", "dagen"],
  week: ["week", "weken"],
  month: ["maand", "maanden"],
  year: ["jaar", "jaren"],
};

/** Frequency inputs: mode, how often, and the unit. Native controls for reliable mobile behaviour. */
export function FrequencyFields({
  initial = defaultFrequency,
  allowNone,
}: FrequencyFieldsProps) {
  const startMode: FrequencyMode =
    initial.mode === "none" && !allowNone ? "fixed" : initial.mode;
  const [mode, setMode] = useState<FrequencyMode>(startMode);
  const [count, setCount] = useState(initial.intervalCount);
  const [unit, setUnit] = useState<FrequencyUnit>(initial.intervalUnit);
  const modes: FrequencyMode[] = allowNone
    ? ["none", "fixed", "after"]
    : ["fixed", "after"];
  const showInterval = mode !== "none";

  return (
    <fieldset className="fieldset">
      <legend className="label">Herhaling</legend>

      <div className="segmented" role="radiogroup" aria-label="Soort herhaling">
        {modes.map((m) => (
          <label key={m} className="segment">
            <input
              type="radio"
              name="frequencyMode"
              value={m}
              checked={mode === m}
              onChange={() => setMode(m)}
            />
            <span>{modeLabels[m]}</span>
          </label>
        ))}
      </div>

      {showInterval ? (
        <div className="interval-row">
          <span className="muted">Herhaal elke</span>
          <input
            className="input input-small"
            type="number"
            name="intervalCount"
            min={1}
            max={366}
            inputMode="numeric"
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            aria-label="Aantal"
          />
          <select
            className="input input-select"
            name="intervalUnit"
            value={unit}
            onChange={(e) => setUnit(e.target.value as FrequencyUnit)}
            aria-label="Eenheid"
          >
            {(Object.keys(unitLabels) as FrequencyUnit[]).map((u) => (
              <option key={u} value={u}>
                {count === 1 ? unitLabels[u][0] : unitLabels[u][1]}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <>
          <input type="hidden" name="intervalCount" value="1" />
          <input type="hidden" name="intervalUnit" value="week" />
        </>
      )}

      {mode === "after" ? (
        <p className="muted hint">
          De volgende taak wordt gepland vanaf het moment dat je deze afrondt.
        </p>
      ) : null}
      {mode === "fixed" ? (
        <p className="muted hint">
          De taak komt terug op vaste data, ook als je hem eerder doet.
        </p>
      ) : null}
    </fieldset>
  );
}
