import { useState } from "react";

function TrackWheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 124)`}>
      <circle r="79" stroke="#373b40" strokeWidth="9" />
      <circle r="83" stroke="#848783" />
      <circle r="78" stroke="#161719" strokeWidth="2" />
      <circle r="74" stroke="#696c70" />
      <g className="trackWheel">
        {Array.from({ length: 32 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${i * 11.25})`}
            d={i % 2 ? "M-7 -3L0 -74" : "M7 -3L0 -74"}
            strokeWidth=".65"
            opacity=".65"
          />
        ))}
        <path
          d="M0 -77V-70M-9 80A81 81 0 0 0 8 80M10 80L13 79"
          stroke="#cbc9be"
          strokeWidth="2"
        />
        <circle r="6" fill="var(--paper)" strokeWidth="2" />
      </g>
    </g>
  );
}

function Tube({
  from: [x, y],
  to: [endX, endY],
  width,
  dark = false,
}: {
  from: [number, number];
  to: [number, number];
  width: number;
  dark?: boolean;
}) {
  const dx = endX - x,
    dy = endY - y;
  return (
    <rect
      transform={`translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
      y={-width / 2}
      width={Math.hypot(dx, dy)}
      height={width}
      rx="1"
      fill={dark ? "url(#carbon)" : "url(#steel)"}
      stroke="#48494a"
      strokeWidth=".55"
    />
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
        viewBox="0 -56 406 268"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="steel" x2="0" y2="1">
            <stop stopColor="#595957" />
            <stop offset=".26" stopColor="#fcfaf0" />
            <stop offset=".46" stopColor="#bdbab0" />
            <stop offset=".87" stopColor="#626365" />
            <stop offset="1" stopColor="#aeaca3" />
          </linearGradient>
          <linearGradient id="carbon" x2="0" y2="1">
            <stop stopColor="#777d83" />
            <stop offset=".35" stopColor="#383c43" />
            <stop offset="1" stopColor="#101114" />
          </linearGradient>
        </defs>
        <TrackWheel x={85} />
        <TrackWheel x={320} />
        <Tube from={[129, -36]} to={[145, 16]} width={7} dark />
        <path d="M117 -37H146L156 -44" strokeWidth="1.5" />
        <path
          d="M103 -49Q132 -45 163 -46Q168 -46 165 -44Q144 -44 124 -36Q114 -33 103 -49Z"
          fill="url(#carbon)"
          stroke="#777c80"
        />
        <Tube from={[269, -3]} to={[276, 17]} width={9} dark />
        <Tube from={[266, 0]} to={[302, -6]} width={10} dark />
        <path
          d="M282 -25L295 -16L301 -6L310 -2"
          stroke="#484d52"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <Tube from={[280, -26]} to={[292, -18]} width={7} dark />
        <Tube from={[302, -6]} to={[310, -2]} width={9} dark />
        <circle cx="310" cy="-2" r="3.5" fill="#090a0b" stroke="#929394" />
        <path
          d="M277 40L289 37L323 125L317 127Z"
          fill="url(#carbon)"
          stroke="#6b7176"
        />
        <Tube from={[182, 134]} to={[281, 26]} width={13} />
        <Tube from={[145, 12]} to={[277, 19]} width={7} />
        <Tube from={[274, 9]} to={[284, 41]} width={11} />
        <Tube from={[142, 6]} to={[182, 134]} width={7} />
        <path
          d="M146 24l6 -2M147 26l6 -2M163 80l6 -2"
          stroke="#eeeae0"
          strokeWidth="1.5"
        />
        <Tube from={[85, 124]} to={[182, 131]} width={5} />
        <Tube from={[85, 124]} to={[177, 15]} width={4} />
        <circle cx="85" cy="124" r="3" fill="#222" />
        <circle cx="320" cy="124" r="2" fill="#222" />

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
          <g className="bikeCrank" stroke="#484b51">
            <circle r="20" strokeWidth="4" />
            {Array.from({ length: 5 }, (_, i) => (
              <path
                key={i}
                transform={`rotate(${72 * i})`}
                d="M0 0V19"
                strokeWidth="4"
              />
            ))}
            <path d="M-27 24L27 -24" strokeWidth="5" stroke="#53565d" />
            {[-1, 1].map((s) => (
              <g key={s} transform={`translate(${27 * s} ${-24 * s})`}>
                <g className="bikePedal">
                  <rect
                    x="-11"
                    y="-4"
                    width="22"
                    height="8"
                    rx="2"
                    fill="#26282b"
                    stroke="#78797a"
                  />
                  <path d="M-7 0H7" strokeDasharray="2 1" stroke="#9a9996" />
                  <rect
                    x="-6"
                    y="3"
                    width="12"
                    height="17"
                    rx="2"
                    fill="#802738"
                    stroke="#aa505b"
                  />
                  <rect x="-3" y="9" width="6" height="4" fill="#251c20" />
                </g>
              </g>
            ))}
            <circle r="3" fill="var(--paper)" />
          </g>
        </g>
      </svg>
    </button>
  );
}
