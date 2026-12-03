// Remix icons (BoardUI's set) per district admin menu route, for the shared AG shell. Unknown routes get the
// dashboard glyph.
import {
  RiAwardLine, RiBriefcase4Line, RiCalendarEventLine, RiChatDeleteLine, RiContactsBook3Line,
  RiDashboardLine, RiFileChartLine, RiFlagLine, RiFocus3Line, RiGiftLine, RiGlobalLine, RiGovernmentLine,
  RiGraduationCapLine, RiGroup2Line, RiHandHeartLine, RiLinksLine, RiMailSettingsLine, RiMapPinLine, RiMegaphoneLine,
  RiMicLine, RiPieChartLine, RiPulseLine, RiReceiptLine, RiRefreshLine, RiSecurePaymentLine, RiShieldUserLine,
  RiStore2Line, RiSurveyLine, RiTeamLine, RiTimeLine, RiVipCrownLine, RiWallet3Line, RiAlarmWarningLine,
  RiBuilding2Line, RiCompass3Line,
} from "@remixicon/react";
import type { IconComponent } from "@/components/ag/AgShell";

const B = "/district-admin-dashboard";

export const DISTRICT_ADMIN_ICONS: Record<string, IconComponent> = {
  [`${B}/overview`]: RiDashboardLine,
  [`${B}/membership`]: RiTeamLine,
  [`${B}/foundation-designations`]: RiHandHeartLine,
  [`${B}/engagement`]: RiPulseLine,
  [`${B}/contacts`]: RiContactsBook3Line,
  [`${B}/foundation`]: RiBriefcase4Line,
  [`${B}/communication`]: RiMegaphoneLine,
  [`${B}/committees`]: RiGroup2Line,
  [`${B}/comms-settings`]: RiMailSettingsLine,
  [`${B}/chat-moderation`]: RiChatDeleteLine,
  [`${B}/job-board`]: RiBuilding2Line,
  [`${B}/egovernance`]: RiGovernmentLine,
  [`${B}/rcc-goals`]: RiFocus3Line,
  [`${B}/rcc`]: RiFlagLine,
  [`${B}/disha-goals`]: RiCompass3Line,
  [`${B}/district-set-goals`]: RiAwardLine,
  [`${B}/goal-setting`]: RiFocus3Line,
  [`${B}/goal-setting-rotary`]: RiFocus3Line,
  [`${B}/grants`]: RiGiftLine,
  [`${B}/surveys`]: RiSurveyLine,
  "/events/manage": RiCalendarEventLine,
  [`${B}/donations`]: RiHandHeartLine,
  [`${B}/speaker-bureau`]: RiMicLine,
  [`${B}/youth-programs`]: RiGraduationCapLine,
  [`${B}/custom-reports`]: RiFileChartLine,
  [`${B}/member-map`]: RiMapPinLine,
  [`${B}/business-directory`]: RiStore2Line,
  [`${B}/targets`]: RiPieChartLine,
  [`${B}/rollover`]: RiRefreshLine,
  [`${B}/service-hours`]: RiTimeLine,
  [`${B}/escalation`]: RiAlarmWarningLine,
  [`${B}/my-district-website`]: RiGlobalLine,
  [`${B}/quick-links`]: RiLinksLine,
  [`${B}/club-dues`]: RiReceiptLine,
  [`${B}/wallet`]: RiWallet3Line,
  [`${B}/payment-accounts`]: RiSecurePaymentLine,
  [`${B}/privacy`]: RiShieldUserLine,
  [`${B}/subscription`]: RiVipCrownLine,
};
