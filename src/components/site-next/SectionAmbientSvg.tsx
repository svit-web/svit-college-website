/**
 * Pure SVG + CSS ambient shapes, curves, and drifting accent lines tucked into
 * the empty side margins and corners of homepage content bands.
 * Uses pathLength={100} so stroke-dashoffset (100 -> 0) loops seamlessly with
 * zero jump across every curve and screen width.
 */
export function SectionAmbientSvg({ variant }: { variant: number }) {
  const mode = variant % 4;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {mode === 0 && (
        <>
          {/* Left sweeping curve + traveling highlight */}
          <svg
            viewBox="0 0 360 640"
            fill="none"
            className="hidden lg:block absolute -left-8 top-0 h-full w-[260px] xl:w-[320px] opacity-90"
          >
            <path
              d="M-30 40 C160 120, 40 300, 210 420 C290 480, 140 590, -20 630"
              stroke="rgba(30,42,90,0.12)"
              strokeWidth="1.5"
            />
            <path
              d="M-30 40 C160 120, 40 300, 210 420 C290 480, 140 590, -20 630"
              pathLength={100}
              stroke="rgba(165,42,42,0.34)"
              strokeWidth="1.75"
              strokeDasharray="16 84"
              strokeLinecap="round"
              style={{ animationDuration: "36s" }}
              className="ambient-dash-flow motion-reduce:animate-none"
            />
            <path
              d="M-40 160 C95 220, 15 390, 140 520"
              stroke="rgba(199,154,75,0.22)"
              strokeWidth="1.25"
              strokeDasharray="5 9"
            />
            <circle
              cx="118"
              cy="192"
              r="5"
              fill="rgba(165,42,42,0.28)"
              style={{ animationDuration: "6s" }}
              className="ambient-node-pulse motion-reduce:animate-none"
            />
            <circle
              cx="206"
              cy="418"
              r="4"
              fill="rgba(30,42,90,0.25)"
              style={{ animationDuration: "7s" }}
              className="ambient-node-pulse-delay motion-reduce:animate-none"
            />
            <g style={{ animationDuration: "10s" }} className="ambient-float-slow motion-reduce:animate-none">
              <rect
                x="48"
                y="322"
                width="12"
                height="12"
                transform="rotate(45 54 328)"
                stroke="rgba(199,154,75,0.4)"
                strokeWidth="1.5"
              />
            </g>
          </svg>

          {/* Right drifting orbital arcs */}
          <svg
            viewBox="0 0 360 640"
            fill="none"
            className="hidden lg:block absolute -right-10 top-6 h-full w-[260px] xl:w-[320px] opacity-90"
          >
            <g
              style={{
                transformOrigin: "280px 220px",
                transformBox: "view-box",
                animationDuration: "72s",
              }}
              className="ambient-spin-very-slow motion-reduce:animate-none"
            >
              <circle
                cx="280"
                cy="220"
                r="140"
                stroke="rgba(30,42,90,0.1)"
                strokeWidth="1.25"
                strokeDasharray="24 14"
              />
              <circle cx="140" cy="220" r="4" fill="rgba(199,154,75,0.45)" />
            </g>
            <path
              d="M390 120 C220 200, 310 380, 150 540"
              stroke="rgba(30,42,90,0.11)"
              strokeWidth="1.4"
            />
            <path
              d="M390 120 C220 200, 310 380, 150 540"
              pathLength={100}
              stroke="rgba(199,154,75,0.38)"
              strokeWidth="1.6"
              strokeDasharray="14 86"
              strokeLinecap="round"
              style={{ animationDuration: "44s" }}
              className="ambient-dash-flow-reverse motion-reduce:animate-none"
            />
            <circle
              cx="244"
              cy="432"
              r="18"
              stroke="rgba(165,42,42,0.18)"
              strokeWidth="1.5"
              style={{ animationDuration: "12s" }}
              className="ambient-float-alt motion-reduce:animate-none"
            />
          </svg>
        </>
      )}

      {mode === 1 && (
        <>
          {/* Top-right blueprint curves & rotating shape */}
          <svg
            viewBox="0 0 380 560"
            fill="none"
            className="hidden lg:block absolute -right-12 -top-6 h-[420px] w-[300px] xl:w-[360px]"
          >
            <path
              d="M40 -10 C120 140, 260 110, 390 250"
              stroke="rgba(30,42,90,0.12)"
              strokeWidth="1.5"
            />
            <path
              d="M40 -10 C120 140, 260 110, 390 250"
              pathLength={100}
              stroke="rgba(30,42,90,0.3)"
              strokeWidth="1.75"
              strokeDasharray="16 84"
              strokeLinecap="round"
              style={{ animationDuration: "38s" }}
              className="ambient-dash-flow motion-reduce:animate-none"
            />
            <path
              d="M110 -20 C175 110, 290 95, 400 200"
              stroke="rgba(199,154,75,0.22)"
              strokeWidth="1.2"
              strokeDasharray="4 10"
            />
            <g
              style={{
                transformOrigin: "280px 120px",
                transformBox: "view-box",
                animationDuration: "72s",
              }}
              className="ambient-spin-very-slow motion-reduce:animate-none"
            >
              <polygon
                points="280,82 314,101 314,139 280,158 246,139 246,101"
                stroke="rgba(165,42,42,0.18)"
                strokeWidth="1.25"
              />
            </g>
            <circle
              cx="195"
              cy="108"
              r="4.5"
              fill="rgba(199,154,75,0.42)"
              style={{ animationDuration: "6.5s" }}
              className="ambient-node-pulse motion-reduce:animate-none"
            />
          </svg>

          {/* Bottom-left diagonal line & floating ring */}
          <svg
            viewBox="0 0 320 420"
            fill="none"
            className="hidden lg:block absolute -left-8 bottom-0 h-[340px] w-[260px] xl:w-[300px]"
          >
            <line
              x1="-20"
              y1="380"
              x2="240"
              y2="120"
              stroke="rgba(30,42,90,0.09)"
              strokeWidth="1.25"
            />
            <line
              x1="-20"
              y1="330"
              x2="180"
              y2="130"
              stroke="rgba(165,42,42,0.15)"
              strokeWidth="1.25"
              strokeDasharray="6 10"
            />
            <circle
              cx="88"
              cy="280"
              r="34"
              stroke="rgba(199,154,75,0.22)"
              strokeWidth="1.5"
              style={{ animationDuration: "11s" }}
              className="ambient-float-slow motion-reduce:animate-none"
            />
            <circle
              cx="154"
              cy="206"
              r="5"
              fill="rgba(165,42,42,0.26)"
              style={{ animationDuration: "7s" }}
              className="ambient-node-pulse-delay motion-reduce:animate-none"
            />
          </svg>
        </>
      )}

      {mode === 2 && (
        <>
          {/* Full-width subtle top wave ribbon */}
          <svg
            viewBox="0 0 1440 160"
            preserveAspectRatio="none"
            fill="none"
            className="hidden md:block absolute inset-x-0 top-0 h-[120px] w-full opacity-90"
          >
            <path
              d="M0 64 C280 18, 520 120, 820 72 C1080 30, 1260 95, 1440 52"
              stroke="rgba(30,42,90,0.09)"
              strokeWidth="1.5"
            />
            <path
              d="M0 64 C280 18, 520 120, 820 72 C1080 30, 1260 95, 1440 52"
              pathLength={100}
              stroke="rgba(165,42,42,0.28)"
              strokeWidth="1.75"
              strokeDasharray="10 90"
              strokeLinecap="round"
              style={{ animationDuration: "46s" }}
              className="ambient-dash-flow motion-reduce:animate-none"
            />
            <path
              d="M0 92 C320 44, 600 138, 920 88 C1180 48, 1310 108, 1440 76"
              stroke="rgba(199,154,75,0.18)"
              strokeWidth="1.2"
              strokeDasharray="4 10"
            />
          </svg>

          {/* Right edge floating minimal shapes */}
          <svg
            viewBox="0 0 220 380"
            fill="none"
            className="hidden lg:block absolute right-0 bottom-4 h-[300px] w-[200px]"
          >
            <g
              style={{ animationDuration: "12s" }}
              className="ambient-float-alt motion-reduce:animate-none"
            >
              <circle cx="145" cy="130" r="24" stroke="rgba(30,42,90,0.14)" strokeWidth="1.4" />
              <circle cx="145" cy="130" r="3.5" fill="rgba(165,42,42,0.3)" />
            </g>
            <g
              style={{ animationDuration: "10s" }}
              className="ambient-float-slow motion-reduce:animate-none"
            >
              <path
                d="M90 250 H110 M100 240 V260"
                stroke="rgba(199,154,75,0.42)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </g>
          </svg>

          {/* Left subtle static dot grid */}
          <svg
            viewBox="0 0 180 180"
            fill="none"
            className="hidden xl:block absolute left-6 bottom-8 h-[130px] w-[130px] opacity-60"
          >
            {[0, 32, 64, 96, 128].map((x) =>
              [0, 32, 64, 96, 128].map((y) => (
                <circle key={`${x}-${y}`} cx={x + 16} cy={y + 16} r="2" fill="rgba(30,42,90,0.18)" />
              )),
            )}
          </svg>
        </>
      )}

      {mode === 3 && (
        <>
          {/* Concentric corner arcs — left */}
          <svg
            viewBox="0 0 320 520"
            fill="none"
            className="hidden lg:block absolute -left-16 top-10 h-[440px] w-[260px]"
          >
            <circle cx="0" cy="260" r="110" stroke="rgba(30,42,90,0.09)" strokeWidth="1.25" />
            <circle
              cx="0"
              cy="260"
              r="165"
              stroke="rgba(165,42,42,0.14)"
              strokeWidth="1.4"
              strokeDasharray="16 14"
              style={{
                transformOrigin: "0px 260px",
                transformBox: "view-box",
                animationDuration: "72s",
              }}
              className="ambient-spin-very-slow motion-reduce:animate-none"
            />
            <circle cx="0" cy="260" r="220" stroke="rgba(199,154,75,0.18)" strokeWidth="1.2" />
            <circle
              cx="165"
              cy="260"
              r="4.5"
              fill="rgba(165,42,42,0.34)"
              style={{ animationDuration: "6s" }}
              className="ambient-node-pulse motion-reduce:animate-none"
            />
          </svg>

          {/* Right rising accent curve + traveling pulse */}
          <svg
            viewBox="0 0 340 600"
            fill="none"
            className="hidden lg:block absolute -right-10 bottom-0 h-full w-[260px] xl:w-[300px]"
          >
            <path
              d="M320 580 C160 470, 260 280, 90 120"
              stroke="rgba(30,42,90,0.1)"
              strokeWidth="1.5"
            />
            <path
              d="M320 580 C160 470, 260 280, 90 120"
              pathLength={100}
              stroke="rgba(165,42,42,0.3)"
              strokeWidth="1.75"
              strokeDasharray="15 85"
              strokeLinecap="round"
              style={{ animationDuration: "42s" }}
              className="ambient-dash-flow-reverse motion-reduce:animate-none"
            />
            <g
              style={{ animationDuration: "12s" }}
              className="ambient-float-alt motion-reduce:animate-none"
            >
              <rect
                x="210"
                y="320"
                width="28"
                height="28"
                transform="rotate(24 224 334)"
                stroke="rgba(199,154,75,0.28)"
                strokeWidth="1.4"
              />
            </g>
            <circle
              cx="148"
              cy="192"
              r="4"
              fill="rgba(30,42,90,0.3)"
              style={{ animationDuration: "7s" }}
              className="ambient-node-pulse-delay motion-reduce:animate-none"
            />
          </svg>
        </>
      )}
    </div>
  );
}
