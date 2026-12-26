export type Weather = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm";

const Cloud = ({ y = 0, soft = false }: { y?: number; soft?: boolean }) => (
  <path
    transform={`translate(0 ${y})`}
    d="M14 36a8 8 0 0 1 .9-15.95A11.5 11.5 0 0 1 37 18.5a8.8 8.8 0 0 1 .5 17.5Z"
    fill={soft ? "#E4E1FA" : "#CECBF6"}
    stroke="#AFA9EC"
    strokeWidth="1.5"
  />
);

/** A little drawing of the weather, in the colours of the site. */
export function WeatherIcon({ kind, day, size = 52, className = "" }: { kind: Weather; day: boolean; size?: number; className?: string }) {
  const small = kind === "partly";
  const light = kind === "clear" || small;
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 48 48" className={`shrink-0 ${className}`}>
      {light && day ? (
        <g transform={small ? "translate(9 -3.4) scale(.82)" : undefined}>
          <g stroke="#EF9F27" strokeWidth="2.4" strokeLinecap="round">
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d="M24 5.5V9.5" transform={`rotate(${i * 45} 24 24)`} />
            ))}
          </g>
          <circle cx="24" cy="24" r="10" fill="#FAC775" stroke="#EF9F27" strokeWidth="1.5" />
        </g>
      ) : null}
      {light && !day ? (
        <g transform={small ? "translate(9 -5) scale(.8)" : undefined}>
          <path d="M30.5 36.5A15 15 0 1 1 25 9.2 12 12 0 0 0 30.5 36.5Z" fill="#FAC775" stroke="#EF9F27" strokeWidth="1.5" strokeLinejoin="round" />
          {small ? null : <path d="M37 12l1.3 3.2 3.2 1.3-3.2 1.3L37 21l-1.3-3.2-3.2-1.3 3.2-1.3Z" fill="#AFA9EC" />}
        </g>
      ) : null}
      {light && !small ? null : <Cloud y={kind === "partly" ? 7.5 : kind === "cloudy" ? 1 : -4} />}
      {kind === "fog" ? <path d="M11 38H33M16 43H38" stroke="#AFA9EC" strokeWidth="2.4" strokeLinecap="round" /> : null}
      {kind === "rain" || kind === "storm" ? <path d="M16 37l-2 5M25 37l-2 5M34 37l-2 5" stroke="#7F77DD" strokeWidth="2.4" strokeLinecap="round" /> : null}
      {kind === "storm" ? <path d="M27 24l-6 9h5l-2 8 7-10h-5Z" fill="#FAC775" stroke="#EF9F27" strokeWidth="1.2" strokeLinejoin="round" /> : null}
      {kind === "snow" ? (
        <g stroke="#7F77DD" strokeWidth="1.8" strokeLinecap="round">
          {[14, 25, 35].map((x, i) => (
            <path key={x} d="M-2.5 0H2.5M-1.25 -2.16L1.25 2.16M-1.25 2.16L1.25 -2.16" transform={`translate(${x} ${i % 2 ? 43 : 39.5})`} />
          ))}
        </g>
      ) : null}
    </svg>
  );
}
