export function Wheel() {
  return (
    <svg viewBox="-250 -250 500 500" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <circle r="216" strokeWidth="45" />
        <circle r="245" strokeWidth="3" />
        {Array.from({ length: 32 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + i * 11.25 + ")"}
            d="M-18 10L0 -195M18 10L0 -195"
            strokeWidth="1.4"
          />
        ))}
        <circle r="33" strokeWidth="13" strokeDasharray="7 4" />
        <circle r="19" strokeWidth="7" />
      </g>
      <g fill="var(--paper)">
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + i * 15 + ")"}
            d="M0 -239h6l-19 46h-6z"
          />
        ))}
      </g>
    </svg>
  );
}
