/**
 * The row of figures on the card.
 *
 * As in the reference: equal columns, each with a large blue number above a
 * small grey all-caps label, all centred. No captions and no difference in
 * weight between them.
 */

export interface Stat {
  /** The figure itself, already formatted. */
  value: string;
  label: string;
}

interface StatGroupProps {
  stats: Stat[];
}

export default function StatGroup({ stats }: StatGroupProps) {
  return (
    <dl className="stats">
      {stats.map((stat) => (
        <div key={stat.label} className="stat">
          {/* Not a live region: a per-second countdown wired to one would
              interrupt a screen reader continuously. See <Announcer />. */}
          <dd className="stat__value">{stat.value}</dd>
          <dt className="stat__label">{stat.label}</dt>
        </div>
      ))}
    </dl>
  );
}
