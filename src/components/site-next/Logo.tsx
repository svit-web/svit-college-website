import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({
  light = false,
  logoUrl,
  instituteName,
  size = "default",
}: {
  light?: boolean;
  logoUrl?: string | null;
  instituteName?: string | null;
  size?: "default" | "lg";
}) {
  const displayName = instituteName || "Sardar Vallabhbhai Institute of Technology";
  const isLarge = size === "lg";

  return (
    <Link href="/" className={cn("flex items-center group", isLarge ? "gap-3.5" : "gap-3")}>
      {logoUrl && (
        <div
          className={cn(
            "relative shrink-0",
            isLarge ? "h-12 w-12 lg:h-[72px] lg:w-[72px]" : "h-12 w-12",
            light && "rounded-full bg-white ring-1 ring-black/5",
          )}
        >
          <Image
            src={logoUrl}
            alt={`${displayName} logo`}
            fill
            sizes={isLarge ? "(min-width: 1024px) 72px, 48px" : "48px"}
            className={cn("object-contain", light && "p-1.5")}
          />
        </div>
      )}
      <div className="leading-tight">
        <div
          className={cn(
            "font-display font-medium",
            isLarge ? "text-base lg:text-lg xl:text-xl" : "text-base",
            light ? "text-white" : "text-navy",
            !isLarge && !light && "lg:text-lg",
          )}
        >
          {displayName}
        </div>
      </div>
    </Link>
  );
}
