import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { fetchPeople, submitVote } from "./api";
import { claimDeviceName, readDeviceName } from "./deviceName";
import Results from "./Results";
import { renderImage, shareImage } from "./share";
import {
  choiceFromSlider,
  choicesFor,
  DAY_CHOICE_LABELS,
  DAY_CHOICES,
  dayVotes,
  fillPercentFromSlider,
  formatDayBadge,
  normalizeName,
  sliderFromChoice,
  SLIDER_MAX,
  tally,
  unavailableVoters,
  weekendDateLabel,
  weekId,
  type Day,
  type Person,
} from "./votes";

const DAYS: { id: Day; title: string }[] = [
  { id: "friday", title: "Fredag" },
  { id: "saturday", title: "Lördag" },
];

/** 0% is leftmost and preselected. */
const DEFAULT_SLIDER = sliderFromChoice("none");

function deviceName(): string | null {
  if (typeof localStorage === "undefined") return null;
  return readDeviceName(localStorage, weekId());
}

function App() {
  const [name, setName] = useState(() => deviceName() ?? "");
  const [nameLocked, setNameLocked] = useState(() => Boolean(deviceName()));
  const [nameError, setNameError] = useState("");
  const [fridayValue, setFridayValue] = useState(DEFAULT_SLIDER);
  const [saturdayValue, setSaturdayValue] = useState(DEFAULT_SLIDER);
  const [people, setPeople] = useState<Person[]>([]);
  const [syncError, setSyncError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const mutatingRef = useRef(false);
  const shareImageRef = useRef<{ key: string; blob: Promise<Blob> } | null>(null);
  const restoredSlidersRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      if (mutatingRef.current) return;

      try {
        const next = await fetchPeople();
        if (!cancelled) {
          setPeople(next);
          setSyncError("");

          // A device that already voted this week gets its saved sliders
          // back the first time the votes load.
          const locked = deviceName();
          const saved = locked ? choicesFor(next, locked) : null;
          if (saved && !restoredSlidersRef.current) {
            restoredSlidersRef.current = true;
            setFridayValue(sliderFromChoice(saved.friday));
            setSaturdayValue(sliderFromChoice(saved.saturday));
          }
        }
      } catch {
        if (!cancelled) {
          setSyncError("Kunde inte hämta röster från servern.");
        }
      }
    }

    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const result = useMemo(() => tally(people), [people]);
  const winningVotes = useMemo(
    () => (result.type === "waiting" ? [] : dayVotes(people, result.type)),
    [people, result.type],
  );
  const unavailable = unavailableVoters(people);
  const resultKey = JSON.stringify([result.type, winningVotes]);

  // Render the share image ahead of time so the share sheet can open straight
  // from the tap; phones refuse to share if the tap is too long ago.
  useEffect(() => {
    if (result.type === "waiting") {
      shareImageRef.current = null;
      return;
    }

    const timer = window.setTimeout(() => {
      const node = resultsRef.current;
      if (!node) return;
      const blob = renderImage(node);
      blob.catch(() => undefined);
      shareImageRef.current = { key: resultKey, blob };
    }, 300);

    return () => window.clearTimeout(timer);
  }, [resultKey, result.type]);

  async function handleShare() {
    const node = resultsRef.current;
    if (!node || result.type === "waiting") return;

    setSharing(true);
    try {
      const cached =
        shareImageRef.current?.key === resultKey ? shareImageRef.current.blob : null;
      const blob = await (cached ?? renderImage(node)).catch(() => renderImage(node));
      const day = result.type === "friday" ? "fredag" : "lordag";
      await shareImage(blob, `vi-spelar-pa-${day}.png`);
    } catch {
      setSyncError("Kunde inte skapa bilden.");
    } finally {
      setSharing(false);
    }
  }

  async function handleVote() {
    const voter = (nameLocked ? deviceName() : null) ?? normalizeName(name);
    if (!voter) {
      setNameError("Ange ett namn för att rösta.");
      nameInputRef.current?.focus();
      return;
    }

    setNameError("");
    setName(voter);
    setSubmitting(true);
    mutatingRef.current = true;
    try {
      setPeople(
        await submitVote(
          voter,
          choiceFromSlider(fridayValue),
          choiceFromSlider(saturdayValue),
        ),
      );
      setName(claimDeviceName(localStorage, voter, weekId()));
      setNameLocked(true);
      restoredSlidersRef.current = true;
      setSyncError("");
    } catch {
      setSyncError("Kunde inte spara rösten.");
    } finally {
      mutatingRef.current = false;
      setSubmitting(false);
    }
  }

  function sliderValue(day: Day): number {
    return day === "friday" ? fridayValue : saturdayValue;
  }

  function setSliderValue(day: Day, value: number) {
    if (day === "friday") setFridayValue(value);
    else setSaturdayValue(value);
  }

  return (
    <main className="voting-screen">
      <header className="masthead">
        <h1 className="masthead-title">
          Ska vi spela
          <br />
          till helgen?
        </h1>
        <label className="field">
          <span className="field-label">Namn</span>
          <input
            ref={nameInputRef}
            className={`field-input${nameError ? " is-invalid" : ""}`}
            type="text"
            name="name"
            autoComplete="name"
            placeholder="Ange namn här"
            value={name}
            readOnly={nameLocked}
            aria-invalid={Boolean(nameError)}
            aria-describedby={
              nameError ? "name-error" : nameLocked ? "name-locked" : undefined
            }
            onChange={(event) => {
              if (nameLocked) return;
              const nextName = event.target.value;
              setName(nextName);
              if (nameError) setNameError("");

              const saved = choicesFor(people, normalizeName(nextName));
              if (saved) {
                setFridayValue(sliderFromChoice(saved.friday));
                setSaturdayValue(sliderFromChoice(saved.saturday));
              }
            }}
          />
          {nameError ? (
            <p id="name-error" className="field-error">
              {nameError}
            </p>
          ) : nameLocked ? (
            <p id="name-locked" className="field-hint">
              Den här enheten kan bara rösta som {name}.
            </p>
          ) : null}
        </label>
      </header>

      <Results
        ref={resultsRef}
        result={result}
        votes={winningVotes}
        sharing={sharing}
        onShare={handleShare}
      />

      <section className="voting-section" aria-label="Röstning">
        {syncError ? <p className="sync-error">{syncError}</p> : null}
        <div className="voting-cards">
          {DAYS.map((day) => {
            const value = sliderValue(day.id);
            const choice = choiceFromSlider(value);

            return (
              <article className={`card card-${day.id}`} key={day.id}>
                <h2 className="card-title">
                  Jag kan spela på{" "}
                  <strong>
                    {day.title} {weekendDateLabel(day.id)}
                  </strong>
                </h2>

                <div className="slider-section">
                  <input
                    className="slider"
                    type="range"
                    min={0}
                    max={SLIDER_MAX}
                    step={1}
                    value={value}
                    style={
                      {
                        "--pct": `${fillPercentFromSlider(value)}%`,
                      } as CSSProperties
                    }
                    aria-label={`${day.title}: hur troligt`}
                    aria-valuetext={DAY_CHOICE_LABELS[choice]}
                    onChange={(event) => {
                      setSliderValue(day.id, Number(event.target.value));
                    }}
                  />
                  <div className="slider-labels">
                    {DAY_CHOICES.map((option, index) => (
                      <button
                        key={option}
                        type="button"
                        className={`slider-label${value === index ? " is-selected" : ""}`}
                        onClick={() => setSliderValue(day.id, index)}
                      >
                        {DAY_CHOICE_LABELS[option]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="badge-row" aria-label={`Röster för ${day.title}`}>
                  {dayVotes(people, day.id).map((vote) => (
                    <span className="badge" key={`${day.id}-${vote.name}`}>
                      {formatDayBadge(vote.name, vote.likelihood)}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}

          {unavailable.length > 0 ? (
            <article className="card card-none">
              <h2 className="card-title card-title-medium">
                Jag kan inte spela alls i helgen
              </h2>
              <div className="badge-row" aria-label="Kan inte spela">
                {unavailable.map((voter) => (
                  <span className="badge" key={`unavailable-${voter}`}>
                    {voter}
                  </span>
                ))}
              </div>
            </article>
          ) : null}
        </div>

        <button
          className="button"
          type="button"
          onClick={handleVote}
          disabled={submitting}
        >
          Rösta!
        </button>
      </section>
    </main>
  );
}

export default App;
