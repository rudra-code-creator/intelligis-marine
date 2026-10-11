export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <defs>
        <linearGradient id="lg-a" x1="0" y1="0" x2="40" y2="40">
          <stop offset="0" stopColor="#2dd4bf" />
          <stop offset="1" stopColor="#00877b" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="10" fill="#0b1d3a" stroke="url(#lg-a)" strokeWidth="1.5" />
      <circle cx="20" cy="17" r="8.5" stroke="url(#lg-a)" strokeWidth="1.6" />
      <path d="M11.5 17h17M20 8.5c2.6 2.6 2.6 14.4 0 17M20 8.5c-2.6 2.6-2.6 14.4 0 17" stroke="#2dd4bf" strokeOpacity="0.6" strokeWidth="1.1" />
      <path d="M7 29c3 -2.6 5.6 -2.6 8.6 0s5.6 2.6 8.6 0 5.6 -2.6 8.6 0" stroke="#2dd4bf" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
