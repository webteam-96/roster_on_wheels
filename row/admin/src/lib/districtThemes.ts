// The district website themes (keys match DistrictWebsiteThemes.Keys on the API and the folders under
// row/district-website/). NULL, empty or unknown = Ether.
export const DISTRICT_THEMES: { key: string; name: string; description: string }[] = [
  { key: "ether",   name: "Ether",   description: "Highlights shown as a stack of cards beside the advertisement." },
  { key: "prism",   name: "Prism",   description: "Split screen: the banner on the left, district details on the right." },
  { key: "orbit",   name: "Orbit",   description: "Full-width banner, with the advertisement as a popup once per visit." },
  { key: "tide",    name: "Tide",    description: "The banner stays in place while each section slides up over it." },
  { key: "transit", name: "Transit", description: "A full-screen banner, then About arrives whole as visitors scroll." },
  { key: "cascade", name: "Cascade", description: "Two banners side by side, each new one sweeping in on a slant." },
  { key: "kinetic", name: "Kinetic", description: "Every banner the district has, rising in turn on a timer." },
];
export const DEFAULT_DISTRICT_THEME = "ether";
