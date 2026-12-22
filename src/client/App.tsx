import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { BrandProfile, SetupStatus } from "../shared/types.ts";
import { api } from "./api.ts";
import { OnboardingWizard } from "./components/OnboardingWizard.tsx";
import { StudioWorkspace } from "./components/StudioWorkspace.tsx";

export const App: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [brands, setBrands] = useState<BrandProfile[]>([]);
  const [activeBrand, setActiveBrand] = useState<BrandProfile | null>(null);
  const [showWizard, setShowWizard] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [status, brandsRes] = await Promise.all([
          api.getSetupStatus(),
          api.listBrands(),
        ]);
        setSetupStatus(status);
        setBrands(brandsRes.brands);
        setActiveBrand(brandsRes.brands[0] ?? null);
        if (brandsRes.brands.length === 0 || !brandsRes.brands.some((b) => b.onboarded)) {
          setShowWizard(true);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-[#FAF7F2] text-sm font-bold text-[#6B6178]">
        <Loader2 className="h-5 w-5 animate-spin text-[#FF3B6B]" /> Cargando ReelForge...
      </div>
    );
  }

  if (showWizard || !activeBrand) {
    return (
      <OnboardingWizard
        setupStatus={setupStatus}
        onSetupUpdated={setSetupStatus}
        onCancel={activeBrand ? () => setShowWizard(false) : undefined}
        onComplete={async (brand, firstIdea) => {
          setBrands((prev) => [brand, ...prev.filter((b) => b.id !== brand.id)]);
          setActiveBrand(brand);
          if (firstIdea) {
            try {
              if (firstIdea.format === "reel") {
                await api.generateReel({
                  brandId: brand.id,
                  topic: firstIdea.title,
                  backgroundTheme: brand.defaultBackground,
                });
              } else {
                await api.generatePost({
                  brandId: brand.id,
                  topic: firstIdea.title,
                  format: "4:5",
                  slideCount: firstIdea.format === "carousel" ? 4 : 1,
                  backgroundTheme: brand.defaultBackground,
                });
              }
            } catch {
              // Still enter studio cleanly
            }
          }
          setShowWizard(false);
        }}
      />
    );
  }

  return (
    <StudioWorkspace
      brands={brands}
      activeBrand={activeBrand}
      setupStatus={setupStatus}
      onSelectBrand={setActiveBrand}
      onBrandUpdated={(updated) => {
        setActiveBrand(updated);
        setBrands((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      }}
      onOpenWizard={() => setShowWizard(true)}
    />
  );
};
