import 'package:flutter/material.dart' hide Text;
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../../../core/features/feature_controller.dart';
import '../../../../../core/theme/app_colors.dart';
import 'package:rotary_flutter_app/core/theme/app_fonts.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';

/// "Quick Links" tab of the District Admin dashboard — mirrors the web landing:
/// a list of cards (Web Links / Sub Groups / Mass Email). Tapping a card opens
/// that module's full detail page.
class QuickLinksTab extends StatelessWidget {
  final int districtId;
  const QuickLinksTab({super.key, required this.districtId});

  @override
  Widget build(BuildContext context) {
    final items = <_QuickLink>[
      _QuickLink(
        icon: Icons.link_rounded,
        color: AppColors.accentBlue,
        title: 'Web Links',
        subtitle: 'Curated URLs, PDFs & pages for the district',
        route: '/districts/$districtId/weblinks',
      ),
      _QuickLink(
        icon: Icons.groups_outlined,
        color: AppColors.success,
        title: 'Sub Groups',
        subtitle: 'Custom member groupings for the current year',
        route: '/districts/$districtId/sub-groups',
      ),
      _QuickLink(
        icon: Icons.mail_outline_rounded,
        color: AppColors.warningDark,
        title: 'Mass Email',
        subtitle: 'Compose & send bulk emails to district recipients',
        route: '/districts/$districtId/mass-emails',
      ),
      _QuickLink(
        icon: Icons.forum_outlined,
        color: AppColors.accentBlue,
        title: 'Goal Messages',
        subtitle: 'Write to the zone about a goal category',
        route: '/districts/$districtId/goal-messages',
      ),
      if (context.watch<FeatureController>().isOn('target_dashboard'))
        _QuickLink(
          icon: Icons.flag_outlined,
          color: AppColors.success,
          title: 'Targets',
          subtitle: 'Live progress of every club against its goals',
          route: '/districts/$districtId/targets',
        ),
      if (context.watch<FeatureController>().isOn('meetings'))
        _QuickLink(
          icon: Icons.fact_check_outlined,
          color: AppColors.accentBlue,
          title: 'Meeting Compliance',
          subtitle: 'Meetings each club held against the monthly rule',
          route: '/districts/$districtId/meeting-compliance',
        ),
      if (context.watch<FeatureController>().isOn('engagement'))
        _QuickLink(
          icon: Icons.celebration_outlined,
          color: AppColors.accentBlue,
          title: 'Engagement',
          subtitle: 'Approve spotlight cards for members',
          route: '/districts/$districtId/engagement',
        ),
      if (context.watch<FeatureController>().isOn('job_board'))
        _QuickLink(
          icon: Icons.work_outline,
          color: AppColors.accentBlue,
          title: 'Job Board Review',
          subtitle: 'Approve, reject or remove job and offer posts by members',
          route: '/districts/$districtId/job-board-review',
        ),
      if (context.watch<FeatureController>().isOn('chat'))
        _QuickLink(
          icon: Icons.forum_outlined,
          color: AppColors.accentBlue,
          title: 'Chat Moderation',
          subtitle: 'Reported chat messages: hide, mute or resolve',
          route: '/districts/$districtId/chat-moderation',
        ),
      _QuickLink(
        icon: Icons.poll_outlined,
        color: AppColors.accentBlue,
        title: 'Surveys and Polls',
        subtitle: 'Create surveys for the district, publish, close and see results',
        route: '/districts/$districtId/surveys-admin',
      ),
      if (context.watch<FeatureController>().isOn('contacts_growth')) ...[
        _QuickLink(
          icon: Icons.contacts_outlined,
          color: AppColors.success,
          title: 'Contacts',
          subtitle: 'Guests, speakers, sponsors and partners of the district',
          route: '/districts/$districtId/contacts',
        ),
        _QuickLink(
          icon: Icons.group_work_outlined,
          color: AppColors.success,
          title: 'Contact Groups',
          subtitle: 'Groups to sort the district contacts',
          route: '/districts/$districtId/contact-groups',
        ),
      ],
      if (context.watch<FeatureController>().isOn('grants'))
        _QuickLink(
          icon: Icons.savings_outlined,
          color: AppColors.success,
          title: 'Grant Applications',
          subtitle: 'Review club grant applications: approve, ask for information, accept reports',
          route: '/districts/$districtId/grants-review',
        ),
      if (context.watch<FeatureController>().isOn('escalation')) ...[
        _QuickLink(
          icon: Icons.notification_important_outlined,
          color: AppColors.warningDark,
          title: 'Escalation Alerts',
          subtitle: 'Alerts sent to AGs and the DG about clubs behind on targets or meetings',
          route: '/districts/$districtId/escalation-alerts',
        ),
        _QuickLink(
          icon: Icons.tune,
          color: AppColors.warningDark,
          title: 'Escalation Settings',
          subtitle: 'When clubs are flagged and how soon the AG and DG are told',
          route: '/districts/$districtId/escalation-settings',
        ),
      ],
      if (context.watch<FeatureController>().isOn('engagement'))
        _QuickLink(
          icon: Icons.celebration_outlined,
          color: AppColors.accentBlue,
          title: 'Engagement Settings',
          subtitle: 'Membership milestones and the Governor message on spotlight cards',
          route: '/districts/$districtId/engagement-settings',
        ),
      _QuickLink(
        icon: Icons.privacy_tip_outlined,
        color: AppColors.accentBlue,
        title: 'Privacy Requests',
        subtitle: 'Approve or reject data export and erasure requests',
        route: '/districts/$districtId/privacy-requests',
      ),
      if (context.watch<FeatureController>().isOn('committees'))
        _QuickLink(
          icon: Icons.account_tree_outlined,
          color: AppColors.accentBlue,
          title: 'Committees',
          subtitle: 'Every district committee per year: documents, messages, move under another',
          route: '/districts/$districtId/committees-admin',
        ),
      if (context.watch<FeatureController>().isOn('service_hours'))
        _QuickLink(
          icon: Icons.timer_outlined,
          color: AppColors.accentBlue,
          title: 'Service Hours Report',
          subtitle: 'Approved service hours and project money of every club this year, with Excel download',
          route: '/districts/$districtId/service-hours-report',
        ),
      _QuickLink(
        icon: Icons.workspace_premium_outlined,
        color: AppColors.accentBlue,
        title: 'Foundation Recognition',
        subtitle: 'Paul Harris Fellows, Major Donors and Bequest Society members of the district',
        route: '/districts/$districtId/foundation-recognition',
      ),
      if (context.watch<FeatureController>().isOn('contacts_growth'))
        _QuickLink(
          icon: Icons.merge_type_outlined,
          color: AppColors.accentBlue,
          title: 'Duplicate Contacts',
          subtitle: 'Contacts that look the same, merged into one',
          route: '/districts/$districtId/contact-duplicates',
        ),
      _QuickLink(
        icon: Icons.admin_panel_settings_outlined,
        color: AppColors.accentBlue,
        title: 'District Admins',
        subtitle: 'Make a member a district admin, set the years, or remove',
        route: '/districts/$districtId/district-admins',
      ),
      if (context.watch<FeatureController>().isOn('goal_setting_rotary'))
        _QuickLink(
          icon: Icons.flag_outlined,
          color: AppColors.accentBlue,
          title: 'Goal Reports',
          subtitle: 'District set goals, Rotary.org and RCC goals, oversight (Excel)',
          route: '/districts/$districtId/goal-reports',
        ),
      _QuickLink(
        icon: Icons.flag_circle_outlined,
        color: AppColors.accentBlue,
        title: 'District Set Goals',
        subtitle: 'Goals per club, section locks and monthly figures',
        route: '/districts/$districtId/set-goals',
      ),
      _QuickLink(
        icon: Icons.stars_outlined,
        color: AppColors.accentBlue,
        title: 'RCC Points',
        subtitle: 'Points the district gives for each RCC goal',
        route: '/districts/$districtId/rcc-points',
      ),
      if (context.watch<FeatureController>().isOn('goal_setting_rotary'))
        _QuickLink(
          icon: Icons.sync_outlined,
          color: AppColors.accentBlue,
          title: 'Rotary.org Sync',
          subtitle: 'Read the goals and achievements of the clubs from Rotary.org',
          route: '/districts/$districtId/rotary-sync',
        ),
      _QuickLink(
        icon: Icons.forward_to_inbox_outlined,
        color: AppColors.accentBlue,
        title: 'Monthly Report Emails',
        subtitle: 'Who gets a copy of each club monthly report',
        route: '/districts/$districtId/cmr-email-settings',
      ),
      if (context.watch<FeatureController>().isOn('volunteers'))
        _QuickLink(
          icon: Icons.record_voice_over_outlined,
          color: AppColors.accentBlue,
          title: 'Speaker Bureau',
          subtitle: 'List, reject, edit and add speakers clubs can book',
          route: '/districts/$districtId/speaker-bureau-admin',
        ),
      if (context.watch<FeatureController>().isOn('youth_programs'))
        _QuickLink(
          icon: Icons.school_outlined,
          color: AppColors.accentBlue,
          title: 'Youth Programs',
          subtitle: 'Youth officers, RYLA and RLI participants, clearances',
          route: '/districts/$districtId/youth-admin',
        ),
      _QuickLink(
        icon: Icons.savings_outlined,
        color: AppColors.accentBlue,
        title: 'Donation Campaigns',
        subtitle: 'Giving campaigns of the district and their donations',
        route: '/districts/$districtId/donation-campaigns',
      ),
      if (context.watch<FeatureController>().isOn('communication'))
        _QuickLink(
          icon: Icons.mail_outline,
          color: AppColors.accentBlue,
          title: 'Email Settings',
          subtitle: 'Sender, language and Governor note for district emails',
          route: '/districts/$districtId/email-settings',
        ),
      if (context.watch<FeatureController>().isOn('communication'))
        _QuickLink(
          icon: Icons.outbox_outlined,
          color: AppColors.accentBlue,
          title: 'Email Delivery',
          subtitle: 'Usage, sender domains, blocked addresses, opt-outs',
          route: '/districts/$districtId/email-delivery',
        ),
      _QuickLink(
        icon: Icons.card_membership_outlined,
        color: AppColors.accentBlue,
        title: 'Subscription',
        subtitle: 'The district plan and clubs flagged by the RI check',
        route: '/districts/$districtId/subscription',
      ),
      _QuickLink(
        icon: Icons.table_chart_outlined,
        color: AppColors.accentBlue,
        title: 'Report Builder',
        subtitle: 'Build, run, export and save reports across the district\'s clubs',
        route: '/districts/$districtId/custom-reports',
      ),
      _QuickLink(
        icon: Icons.event_repeat_outlined,
        color: AppColors.accentBlue,
        title: 'Year-end Rollover',
        subtitle: 'What carries into the next Rotary year',
        route: '/districts/$districtId/rollover',
      ),
    ];

    return RowListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      separatorBuilder: (_, __) => const SizedBox(height: 12),
      itemBuilder: (ctx, i) => _QuickLinkCard(
        item: items[i],
        onTap: () => ctx.push(items[i].route),
      ),
    );
  }
}

class _QuickLink {
  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;
  final String route;
  const _QuickLink({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
    required this.route,
  });
}

class _QuickLinkCard extends StatelessWidget {
  final _QuickLink item;
  final VoidCallback onTap;
  const _QuickLinkCard({required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.slate200),
          ),
          child: Row(
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: item.color.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(item.icon, color: item.color, size: 23),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      item.title,
                      style: AppFonts.body(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      item.subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: AppFonts.body(
                        fontSize: 13,
                        color: AppColors.slate500,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              const Icon(Icons.chevron_right_rounded,
                  size: 22, color: AppColors.slate400),
            ],
          ),
        ),
      ),
    );
  }
}
