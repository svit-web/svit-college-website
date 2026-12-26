import type { CSSProperties } from "react";
import { Building2 } from "lucide-react";
import type { RecruiterRow } from "@/lib/homepage";

function RecruiterItem({ recruiter }: { recruiter: RecruiterRow }) {
  const content = recruiter.logo_url ? (
    // eslint-disable-next-line @next/next/no-img-element -- decorative marquee logo, arbitrary aspect ratio
    <img
      src={recruiter.logo_url}
      alt={recruiter.company_name}
      className="h-16 w-auto max-w-[180px] object-contain transition-transform duration-300 group-hover:scale-105 md:h-20 md:max-w-[210px]"
    />
  ) : (
    <span className="inline-flex items-center gap-2.5 text-base font-semibold text-navy md:text-lg">
      <Building2 className="h-5 w-5 shrink-0 text-crimson" />
      <span>{recruiter.company_name}</span>
    </span>
  );

  const cardClass =
    "mr-4 inline-flex h-28 min-w-[190px] shrink-0 items-center justify-center rounded-none border border-line bg-surface px-7 py-4 shadow-2xs transition-all duration-300 hover:-translate-y-0.5 hover:border-navy/30 hover:shadow-md md:mr-5 md:h-32 md:min-w-[220px] md:px-8";

  // website_url was collected in the admin form but never rendered anywhere
  // — wire it up as the logo/name's link target when present, instead of
  // leaving it dead.
  return (
    <span className="group inline-flex items-center whitespace-nowrap">
      {recruiter.website_url ? (
        <a
          href={recruiter.website_url}
          target="_blank"
          rel="noopener noreferrer"
          className={cardClass}
        >
          {content}
        </a>
      ) : (
        <span className={cardClass}>{content}</span>
      )}
    </span>
  );
}

/**
 * Continuous GPU-composited recruiter logo marquee that pauses smoothly when
 * hovered or keyboard-focused.
 */
export function RecruitersMarquee({ recruiters }: { recruiters: RecruiterRow[] }) {
  if (!recruiters || recruiters.length === 0) return null;

  const durationSec = Math.max(24, Math.round(recruiters.length * 2.5));

  return (
    <div className="recruiter-marquee-wrap mt-5 overflow-hidden py-2 [-webkit-mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)] [mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)]">
      <div
        style={{ "--marquee-duration": `${durationSec}s` } as CSSProperties}
        className="recruiter-marquee-track flex w-max items-center will-change-transform"
      >
        <div className="flex shrink-0 items-center">
          {recruiters.map((r, i) => (
            <RecruiterItem key={`a-${r.company_name}-${i}`} recruiter={r} />
          ))}
        </div>
        <div className="flex shrink-0 items-center" aria-hidden="true">
          {recruiters.map((r, i) => (
            <RecruiterItem key={`b-${r.company_name}-${i}`} recruiter={r} />
          ))}
        </div>
      </div>
    </div>
  );
}
