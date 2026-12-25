import { useState } from "react";

function TrackWheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 124)`}>
      <circle r="81" strokeWidth="5" />
      <circle r="75" strokeWidth="6" opacity=".34" />
      <g className="trackWheel">
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${i * 15})`}
            d="M-4 2L0 -72"
            strokeWidth=".65"
            opacity=".65"
          />
        ))}
        <path
          d="M0 -78V-70M-4 -78L-6 -72M4 -78L2 -72"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        <circle r="6" fill="var(--paper)" strokeWidth="2" />
      </g>
    </g>
  );
}

export function FixedGear() {
  const [run, replay] = useState(0);
  return (
    <button
      type="button"
      className={run ? "fixedGear replay" : "fixedGear"}
      aria-label="Прокрутить педали"
      onClick={() => replay((n) => n + 1)}
    >
      <svg
        key={run}
        viewBox="0 0 424 214"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <TrackWheel x={85} />
        <TrackWheel x={339} />
        <g strokeLinecap="round">
          <path d="M182 134L146 18M295 67L279 16L317 10" strokeWidth="5" />
          <path
            d="M121 15Q135 13 149 15L174 15Q162 20 144 20H127Z"
            fill="currentColor"
          />
          <path d="M313 10H326C349 10 350 41 331 44L317 46" strokeWidth="6" />
          <g stroke="var(--accent)">
            <path d="M158 53L85 124L182 134" strokeWidth="3" />
            <path d="M182 134L156 47H289L295 67Z" strokeWidth="7" />
            <path d="M289 47L281 22M295 67L319 112L339 124" strokeWidth="5" />
          </g>
        </g>
        <text
          x="214"
          y="49"
          fontSize="5"
          fontWeight="900"
          letterSpacing="1"
          fill="var(--paper)"
          stroke="none"
        >
          FIXIECRIT
        </text>
        <g transform="translate(85 124)">
          <circle
            className="trackWheel"
            r="8.6"
            strokeWidth="3"
            strokeDasharray="2 1"
          />
        </g>
        <path
          className="bikeChain"
          d="M85 115.4L182 112.5A21.5 21.5 0 1 1 177 155L83 132.4A8.6 8.6 0 0 1 85 115.4Z"
          strokeDasharray="2 1"
          strokeWidth="1.6"
        />
        <g transform="translate(182 134)">
          <g className="bikeCrank">
            <circle r="20" strokeWidth="4" />
            {Array.from({ length: 5 }, (_, i) => (
              <path
                key={i}
                transform={`rotate(${72 * i})`}
                d="M0 0V19"
                strokeWidth="4"
              />
            ))}
            <path d="M-32 26L32 -26" strokeWidth="5" stroke="var(--accent)" />
            {[-1, 1].map((s) => (
              <g key={s} transform={`translate(${32 * s} ${-26 * s})`}>
                <path className="bikePedal" d="M-10 0H10" strokeWidth="4" />
              </g>
            ))}
            <circle r="3" fill="var(--paper)" />
          </g>
        </g>
      </svg>
    </button>
  );
}
