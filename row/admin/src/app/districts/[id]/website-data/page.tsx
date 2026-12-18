"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict } from "@/services/api";
import { AgCard, AgPage } from "@/components/ag/AgUi";
import { Button as AgButton } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton, PageHead } from "@/app/districts/agAdminParts";
import { Globe, ImageIcon, Megaphone, Share2, Phone, List, Info, Languages } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useIsPathOff } from "@/components/FeatureGate";

const DISTRICT_WEBSITE_MODULES = [
  { key: "banners", name: "Banner Photos", icon: "ImageIcon", route: "banners", desc: "Photos rotating at the top of the website." },
  { key: "advertisements", name: "Advertisement Area", icon: "Megaphone", route: "advertisements", desc: "Sponsor and partner adverts shown on the site." },
  { key: "social_media_links", name: "Social Media Links", icon: "Share2", route: "social_media_links", desc: "The district's social media pages." },
  { key: "contact_details", name: "Contact Details", icon: "Phone", route: "contact_details", desc: "Address, phone and email shown in the footer." },
  { key: "menu_list", name: "Menu List", icon: "List", route: "menu_list", desc: "The website's top navigation and its sub-menus." },
  { key: "about", name: "About", icon: "Info", route: "about", desc: "The About us page text and pictures." },
  { key: "languages", name: "Languages", icon: "Languages", route: "languages", desc: "Languages the website is offered in." },
  { key: "extras", name: "Website extras", icon: "Share2", route: "extras", desc: "Extra website settings and sections." },
  { key: "wordpress", name: "WordPress connector", icon: "Globe", route: "wordpress", desc: "Connect an existing WordPress site." },
];

function getModuleIcon(iconName: string) {
  const iconMap: Record<string, React.ReactNode> = {
    ImageIcon: <ImageIcon className="h-10 w-10 text-primary" />,
    Megaphone: <Megaphone className="h-10 w-10 text-primary" />,
    Share2: <Share2 className="h-10 w-10 text-primary" />,
    Phone: <Phone className="h-10 w-10 text-primary" />,
    List: <List className="h-10 w-10 text-primary" />,
    Info: <Info className="h-10 w-10 text-primary" />,
    Languages: <Languages className="h-10 w-10 text-primary" />,
  };
  return iconMap[iconName] || <Globe className="h-10 w-10 text-primary" />;
}

export default function DistrictWebsiteDataPage() {
  const params = useParams();
  const districtId = Number(params.id);
  const router = useRouter();
  const [districtNumber, setDistrictNumber] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [navigatingKey, setNavigatingKey] = useState<string | null>(null);
  const isPathOff = useIsPathOff(); // the cards navigate with router.push, so FeatureGate cannot hide them itself

  useEffect(() => {
    async function fetchData() {
      try {
        const district = await getDistrict(districtId);
        setDistrictNumber(district.districtNumber);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [districtId]);

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={`/districts/${districtId}/dashboard`}
          title={districtNumber ? `District ${districtNumber} website` : "District website"}
          lead="Everything that shows on the district's public website. Pick a part to edit it."
        />

        {loading && <ListSkeleton rows={4} />}

        {error && <EmptyCard title="The website settings could not load" text={error} />}

        {!loading && !error && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {DISTRICT_WEBSITE_MODULES.filter((mod) => !isPathOff(`/districts/${districtId}/website-data/${mod.route}`)).map((mod) => (
              <AgCard key={mod.key} className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-accent-700 [&_svg]:size-5">{getModuleIcon(mod.icon)}</span>
                  <h2 className="m-0 text-headline-semibold text-text-primary">{mod.name}</h2>
                </div>
                <p className="m-0 flex-1 text-body-regular text-text-secondary">{mod.desc}</p>
                <div className="flex justify-end">
                  <AgButton variant="secondary" size="small" disabled={navigatingKey === mod.key} onClick={() => { setNavigatingKey(mod.key); router.push(`/districts/${districtId}/website-data/${mod.route}`); }}>
                    {navigatingKey === mod.key ? "Opening" : "Edit"}
                  </AgButton>
                </div>
              </AgCard>
            ))}
          </div>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
