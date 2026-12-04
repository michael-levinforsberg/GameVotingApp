import { forwardRef } from "react";
import fridayBack from "./assets/results/friday-back.jpg";
import fridayFront from "./assets/results/friday-front.jpg";
import saturdayBack from "./assets/results/saturday-back.jpg";
import saturdayFront from "./assets/results/saturday-front.jpg";
import waitingImage from "./assets/results/waiting.jpg";
import shareIcon from "./assets/share-icon.svg";
import { formatDayBadge, type DayVote, type Result } from "./votes";

type Crop = { width: number; height: number; left: number; top: number };

type Photo = {
  src: string;
  caption: string;
  crop: Crop;
  /** Tilted to the right (behind) or to the left (in front). */
  tilt: "back" | "front" | "solo";
};

const PHOTOS: Record<Result["type"], Photo[]> = {
  friday: [
    {
      src: fridayBack,
      caption: "The Finals",
      crop: { width: 134.15, height: 107.01, left: -24.32, top: -4.39 },
      tilt: "back",
    },
    {
      src: fridayFront,
      caption: "Friends at war",
      crop: { width: 180.5, height: 101.53, left: -41.33, top: 0.06 },
      tilt: "front",
    },
  ],
  saturday: [
    {
      src: saturdayBack,
      caption: "Geoguessr gods",
      crop: { width: 269.9, height: 215.3, left: 0.15, top: -50.47 },
      tilt: "back",
    },
    {
      src: saturdayFront,
      caption: "I golfbilen tillsammans",
      crop: { width: 405.68, height: 228.2, left: -156.05, top: -64.34 },
      tilt: "front",
    },
  ],
  waiting: [
    {
      src: waitingImage,
      caption: "Zzz....",
      crop: { width: 250.62, height: 140.97, left: -63.17, top: -36.99 },
      tilt: "solo",
    },
  ],
};

function Polaroid({ photo }: { photo: Photo }) {
  const { crop } = photo;
  return (
    <div className={`polaroid-slot polaroid-${photo.tilt}`}>
      <figure className="polaroid">
        <div className="polaroid-photo">
          <img
            src={photo.src}
            alt=""
            style={{
              width: `${crop.width}%`,
              height: `${crop.height}%`,
              left: `${crop.left}%`,
              top: `${crop.top}%`,
            }}
          />
        </div>
        <figcaption className="polaroid-caption">{photo.caption}</figcaption>
      </figure>
    </div>
  );
}

type ResultsProps = {
  result: Result;
  votes: DayVote[];
  sharing: boolean;
  onShare: () => void;
};

const Results = forwardRef<HTMLElement, ResultsProps>(function Results(
  { result, votes, sharing, onShare },
  ref,
) {
  return (
    <section
      ref={ref}
      className={`results results-${result.type}`}
      aria-live="polite"
      aria-label="Resultat"
    >
      <div className="polaroids">
        {PHOTOS[result.type].map((photo) => (
          <Polaroid key={photo.caption} photo={photo} />
        ))}
      </div>

      {result.type === "waiting" ? (
        <p className="results-waiting">
          Inväntar
          <br />
          Resultat
        </p>
      ) : (
        <>
          <p className="results-kicker">Vi spelar på</p>
          <p className="results-day">
            {result.type === "friday" ? "Fredag" : "Lördag"}
          </p>
          <div className="badge-row results-badges">
            {votes.map((vote) => (
              <span className="badge" key={vote.name}>
                {formatDayBadge(vote.name, vote.likelihood)}
              </span>
            ))}
          </div>
          <button
            type="button"
            className="button-outline"
            data-share-exclude
            onClick={onShare}
            disabled={sharing}
          >
            <img src={shareIcon} alt="" width={16} height={16} />
            Dela
          </button>
        </>
      )}
    </section>
  );
});

export default Results;
