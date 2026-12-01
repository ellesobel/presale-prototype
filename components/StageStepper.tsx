/**
 * The three-step rail above the card.
 *
 * As on the live page: a grey line joining the dots, white over the stretch
 * already travelled, with larger white dots for the steps reached. All
 * labels are white. No checkmarks, no "you are here" caption.
 */

import { stages } from "../config/prototypeConfig";

interface StageStepperProps {
  /** Index into `stages` for the step the participant is currently on. */
  currentIndex: number;
}

export default function StageStepper({ currentIndex }: StageStepperProps) {
  return (
    <nav className="stepper" aria-label="Presale progress">
      <ol className="stepper__list">
        <li className="stepper__rail" aria-hidden="true">
          <span
            className="stepper__done"
            style={{ width: `${(Math.max(0, currentIndex) / (stages.length - 1)) * 100}%` }}
          />
        </li>

        {stages.map((stage, i) => {
          const reached = i <= currentIndex;

          return (
            <li
              key={stage.id}
              className={`stepper__step ${reached ? "is-reached" : ""}`}
              aria-current={i === currentIndex ? "step" : undefined}
            >
              <span className="stepper__marker" />
              <span className="stepper__label">{stage.label}</span>

              {/* Spoken only. The visual rail distinguishes the steps by shade
                  alone, which a screen reader cannot convey. */}
              <span className="sr-only">
                {i < currentIndex ? " (completed)" : i > currentIndex ? " (not started)" : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
