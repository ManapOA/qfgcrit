export function Chainring() {
  return (
    <svg
      className="chainring"
      viewBox="-250 -250 500 500"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <path
          id="rimType"
          d="M0 -169a169 169 0 1 1 0 338a169 169 0 1 1 0 -338"
        />
        <mask
          id="spider"
          maskUnits="userSpaceOnUse"
          x="-250"
          y="-250"
          width="500"
          height="500"
        >
          <circle r="236" fill="white" />
          <circle r="35" />
          {Array.from({ length: 5 }, (_, i) => (
            <g key={i} transform={`rotate(${72 * i})`}>
              <circle cy="-133" r="9" />
              <path
                d="M-15 -64 Q0 -47 15 -64 L63 -115 Q73 -128 57 -135 A146 146 0 0 0 -57 -135 Q-73 -128 -63 -115Z"
                transform="rotate(36)"
              />
            </g>
          ))}
        </mask>
      </defs>
      <g fill="currentColor">
        {Array.from({ length: 48 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${7.5 * i})`}
            d="M-11 -234Q-6 -235 -5 -246H5Q6 -235 11 -234Z"
          />
        ))}
        <circle r="236" mask="url(#spider)" />
      </g>
      <g fill="var(--paper)">
        <circle r="227" fill="none" stroke="var(--paper)" strokeWidth="2" />
        {[0, 120, 240].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <text
              fontFamily="var(--display)"
              fontWeight="700"
              fontSize="62"
              letterSpacing="2"
            >
              <textPath
                href="#rimType"
                textLength="296"
                lengthAdjust="spacingAndGlyphs"
              >
                FIXIECRIT
              </textPath>
            </text>
            <path
              d="M-8 -209H0L-11 -174H-19ZM6 -209H14L3 -174H-5Z"
              transform="rotate(110)"
            />
          </g>
        ))}
      </g>
    </svg>
  );
}
