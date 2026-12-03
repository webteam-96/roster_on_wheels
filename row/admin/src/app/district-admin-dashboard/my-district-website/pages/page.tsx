"use client";

// District website: Pages and Layout (website builder). Card "pages" on My District Website.
import { useAuth } from "@/contexts/AuthContext";
import { ButtonLink } from "@/components/base/buttons/button";
import { AgPage } from "@/components/ag/AgUi";
import { EmptyCard } from "@/app/districts/agAdminParts";
import { ArrowLeft } from "@/components/icons";
import WebsiteBuilder from "@/components/website-builder/WebsiteBuilder";

export default function DistrictWebsitePagesPage() {
  const { selectedDistrictId } = useAuth();
  const districtId = selectedDistrictId ?? 0;

  return (
    <AgPage>
      {districtId > 0
        ? <WebsiteBuilder scope="districts" ownerId={districtId} back="/district-admin-dashboard/my-district-website" />
        : <EmptyCard title="Pick a district first" text="Choose a district in the top bar to edit its website pages." action={<ButtonLink href="/district-admin-dashboard/my-district-website" variant="secondary" size="small" leadingIcon={ArrowLeft}>My district website</ButtonLink>} />}
    </AgPage>
  );
}
