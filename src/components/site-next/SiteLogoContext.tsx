"use client";

import { createContext, useContext, type ReactNode } from "react";

const SiteLogoContext = createContext<string | null>(null);

export function SiteLogoProvider({
  logoUrl,
  children,
}: {
  logoUrl: string | null;
  children: ReactNode;
}) {
  return <SiteLogoContext.Provider value={logoUrl}>{children}</SiteLogoContext.Provider>;
}

export function useSiteLogo(): string | null {
  return useContext(SiteLogoContext);
}
