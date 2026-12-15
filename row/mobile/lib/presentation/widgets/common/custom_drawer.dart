import 'package:cached_network_image/cached_network_image.dart';
import 'package:rotary_flutter_app/core/i18n/live_translator.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:flutter/services.dart' show SystemUiOverlayStyle;
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:package_info_plus/package_info_plus.dart';
import '../../../core/constants/api_constants.dart';
import '../../../core/constants/feature_flags.dart';
import '../../../core/features/feature_controller.dart';
import '../../../core/security/biometric_controller.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_gradients.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/routing/route_names.dart';
import '../../providers/auth_provider.dart';
import 'package:rotary_flutter_app/core/theme/app_fonts.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';

class _DrawerItem {
  final String title;
  final IconData icon;
  final String route;
  final bool superAdminOnly;
  /// Open on top of the current screen so its app bar offers back (the member's own screens have no other way out).
  final bool push;

  const _DrawerItem(this.title, this.icon, this.route, {this.superAdminOnly = false, this.push = false});
}

// One entry-point to /settings — that screen now hosts Theme, Font, App Lock,
// Unified Tiles (and admin-only Configuration when applicable).
const _settingsItems = [
  _DrawerItem('Settings', Icons.settings_rounded, RouteNames.settings, push: true, // Back returns home
      superAdminOnly: false),
];

// The member's own items; each shows only while its module switch is on (FeatureController).
const _meItems = [
  (feature: 'planning_mode', item: _DrawerItem('Next year', Icons.event_repeat_outlined, RouteNames.nextYear, push: true)),
  (feature: 'chat', item: _DrawerItem('Chat', Icons.chat_bubble_outline, RouteNames.chat, push: true)),
  (feature: 'membership_fields', item: _DrawerItem('My Foundation designations', Icons.workspace_premium_outlined, RouteNames.myDesignations, push: true)),
  (feature: 'committees', item: _DrawerItem('My committees', Icons.groups_outlined, RouteNames.myCommittees, push: true)),
  (feature: 'volunteers', item: _DrawerItem('Volunteering', Icons.volunteer_activism_outlined, RouteNames.volunteers, push: true)),
  (feature: 'volunteers', item: _DrawerItem('My meeting duties', Icons.assignment_ind_outlined, RouteNames.myDuties, push: true)),
  (feature: 'surveys', item: _DrawerItem('Surveys', Icons.poll_outlined, RouteNames.surveys, push: true)),
  (feature: 'youth_programs', item: _DrawerItem('Youth programs', Icons.shield_outlined, RouteNames.youth, push: true)),
  (feature: 'service_hours', item: _DrawerItem('My service hours', Icons.handshake_outlined, RouteNames.serviceHours, push: true)),
  (feature: 'participation_points', item: _DrawerItem('My participation points', Icons.emoji_events_outlined, RouteNames.participationPoints, push: true)),
  (feature: 'contacts_growth', item: _DrawerItem('Invite a guest', Icons.group_add_outlined, RouteNames.inviteGuest, push: true)),
  (feature: 'donations', item: _DrawerItem('Donations', Icons.savings_outlined, RouteNames.donations, push: true)),
  (feature: 'contacts_growth', item: _DrawerItem('My prospect follow-ups', Icons.checklist_rounded, RouteNames.prospectTasks, push: true)),
  // Member map + business directory (gap agent): no platform switch, so the keys count as on.
  (feature: 'member_map', item: _DrawerItem('Member map', Icons.map_outlined, RouteNames.memberMap, push: true)),
  (feature: 'business_directory', item: _DrawerItem('Business directory', Icons.storefront_outlined, RouteNames.businessDirectory, push: true)),
  (feature: 'website_extras', item: _DrawerItem('Share our website', Icons.qr_code_2_outlined, RouteNames.shareWebsite, push: true)),
  (feature: 'job_board', item: _DrawerItem('Jobs and offers', Icons.work_outline, RouteNames.jobBoard, push: true)),
];

// "My meeting duties" shares the volunteers module but belongs to the Speakers & Duties menu entry.
bool _isOn(FeatureController features, ({String feature, _DrawerItem item}) m) =>
    features.isOn(m.feature) && features.isMemberItemOn(m.item.route == RouteNames.myDuties ? 'duties' : m.feature);

const _supportItems = [
  _DrawerItem('Helpline', Icons.support_agent_rounded, RouteNames.helpline, push: true),
];

class CustomDrawer extends StatelessWidget {
  const CustomDrawer({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final features = context.watch<FeatureController>();
    final currentRoute = GoRouterState.of(context).uri.toString();

    // Built only while the drawer is open. Android's back gesture asks the app first only when a PopScope says so;
    // without it, back left the app instead of closing the drawer.
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) Scaffold.of(context).closeDrawer();
      },
      child: _drawer(context, auth, features, currentRoute),
    );
  }

  Widget _drawer(BuildContext context, AuthProvider auth, FeatureController features, String currentRoute) {
    // Light status-bar icons over the dark blue profile header.
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
      child: Drawer(
      backgroundColor: AppColors.white,
      surfaceTintColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.only(
          topRight: Radius.circular(24),
          bottomRight: Radius.circular(24),
        ),
      ),
      child: Column(
        children: [
          // ── Profile Header ─────────────────────────────────────────────
          GestureDetector(
            onTap: () {
              Navigator.of(context).pop();
              context.push(RouteNames.profile);
            },
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(AppSpacing.lg, 60, AppSpacing.lg, AppSpacing.lg),
              decoration: BoxDecoration(
                gradient: AppGradients.royalSweep,

              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      // Avatar circle
                      Container(
                        width: 68,
                        height: 68,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          border: Border.all(color: AppColors.white.withOpacity(0.5), width: 3),

                        ),
                        child: ClipOval(
                          child: _buildAvatarContent(auth),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              auth.memberName.isNotEmpty ? auth.memberName : 'Member',
                              style: AppTextStyles.h4.copyWith(
                                color: AppColors.white,
                                fontWeight: FontWeight.bold,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 4),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: AppColors.goldPrime,
                                borderRadius: BorderRadius.circular(20),

                              ),
                              child: Text(
                                'View profile',
                                style: AppFonts.body(
                                  color: AppColors.darkBg,
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),
                  // Role badges (deduped, scope-aware)
                  if (auth.roleBadges.isNotEmpty)
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: auth.roleBadges
                          .map((label) => Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 10, vertical: 4),
                                decoration: BoxDecoration(
                                  color: AppColors.white.withOpacity(0.15),
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(
                                      color:
                                          AppColors.white.withOpacity(0.2)),
                                ),
                                // The role is app text, the club or district after " · " is a name.
                                child: Text(
                                  label.contains(' · ')
                                      ? '${TranslationScope.of(context, label.substring(0, label.indexOf(' · ')))}${label.substring(label.indexOf(' · '))}'
                                      : label,
                                  style: AppFonts.body(
                                    color: AppColors.white,
                                    fontSize: 9,
                                    fontWeight: FontWeight.w700,
                                    letterSpacing: 0.3,
                                  ),
                                ),
                              ))
                          .toList(),
                    ),
                ],
              ),
            ),
          ),

          // ── Menu items ─────────────────────────────────────────────────
          Expanded(
            child: _ScrollHintList(
              children: revealAll(axis: Axis.horizontal, [
                _buildSectionLabel('Preferences'),
                ..._settingsItems
                    .map((item) => _buildItem(context, item, currentRoute)),
                if (_meItems.any((m) => _isOn(features, m))) ...[
                  _buildSectionLabel('Me'),
                  for (final m in _meItems)
                    if (_isOn(features, m) &&
                        (m.feature != 'donations' || kMemberPaymentsEnabled || auth.isAdmin))
                      _buildItem(context, m.item, currentRoute),
                  // Friends of the club: the club's managers only (the API refuses everyone else)
                  if (features.isOn('contacts_growth') && auth.isClubAdmin)
                    _buildItem(context, const _DrawerItem('Friends of the club', Icons.volunteer_activism_outlined, RouteNames.friends, push: true), currentRoute),
                ],
                // Years of service and anniversaries of the member's clubs (gap agent).
                if (auth.memberClubIds.isNotEmpty) ...[
                  _buildSectionLabel('Club'),
                  _buildItem(context, const _DrawerItem('Birthdays and anniversaries', Icons.cake_outlined, RouteNames.anniversaries, push: true), currentRoute),
                ],
                _buildSectionLabel('Support'),
                ..._supportItems
                    .map((item) => _buildItem(context, item, currentRoute)),
              ]),
            ),
          ),

          // ── Logout ─────────────────────────────────────────────────────
          Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: InkWell(
              onTap: () async {
                final confirmed = await _confirmLogout(context);
                if (!confirmed) return;
                if (!context.mounted) return;
                final biometric = context.read<BiometricController>();
                // Capture the router BEFORE popping the drawer — once the
                // drawer closes, this `context` is unmounted, so a post-pop
                // `context.go` would silently no-op. Using the captured router
                // makes the reset reliable: `go` clears the whole stack, so no
                // previous-session screen (e.g. a club overview) can linger.
                final router = GoRouter.of(context);
                Navigator.of(context).pop();
                await biometric.clear();
                await auth.logout();
                router.go(RouteNames.login);
              },
              borderRadius: BorderRadius.circular(16),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
                decoration: BoxDecoration(
                  color: AppColors.error.withOpacity(0.08),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.error.withOpacity(0.1)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.logout_rounded, color: AppColors.error, size: 22),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        'Logout Account',
                        style: AppTextStyles.bodySemiBold.copyWith(color: AppColors.error),
                      ),
                    ),
                    Icon(Icons.chevron_right_rounded, color: AppColors.error.withOpacity(0.5), size: 20),
                  ],
                ),
              ),
            ),
          ),
          const _VersionFooter(),
          const SizedBox(height: AppSpacing.sm),
        ],
      ),
      ),
    );
  }

  Future<bool> _confirmLogout(BuildContext context) async {
    final result = await showRowDialog<bool>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        titlePadding: const EdgeInsets.fromLTRB(24, 24, 24, 8),
        contentPadding: const EdgeInsets.fromLTRB(24, 0, 24, 8),
        actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        title: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: AppColors.error.withOpacity(0.1),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.logout_rounded, color: AppColors.error, size: 22),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                'Logout',
                style: AppFonts.display(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
          ],
        ),
        content: Text(
          'Are you sure you want to log out of your account?',
          style: AppFonts.body(fontSize: 14,
            color: AppColors.textSecondary,
            height: 1.45,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            style: TextButton.styleFrom(
              foregroundColor: AppColors.textSecondary,
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
            ),
            child: Text(
              'Cancel',
              style: AppFonts.body(fontSize: 14,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            style: TextButton.styleFrom(
              backgroundColor: AppColors.error,
              foregroundColor: AppColors.white,
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            child: Text(
              'Logout',
              style: AppFonts.body(fontSize: 14,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
    return result ?? false;
  }

  String _initials(String name) {
    final parts = name.trim().split(' ').where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts[0][0].toUpperCase();
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }

  Widget _buildAvatarContent(AuthProvider auth) {
    final fallback = Container(
      color: AppColors.white.withOpacity(0.2),
      child: Center(
        child: Text(
          _initials(auth.memberName),
          style: AppFonts.body(
            color: AppColors.white,
            fontSize: 24,
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
    );
    final url = ApiConstants.mediaUrl(auth.profilePhotoPath);
    if (url.isEmpty) return fallback;
    return CachedNetworkImage(
      imageUrl: url,
      fit: BoxFit.cover,
      width: 68,
      height: 68,
      placeholder: (_, __) => fallback,
      errorWidget: (_, __, ___) => fallback,
    );
  }

  Widget _buildSectionLabel(String label) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, AppSpacing.sm),
      child: Text(
        label,
        style: AppFonts.body(
          fontWeight: FontWeight.w600,
          letterSpacing: 0,
          fontSize: 13,
          color: AppColors.textMuted,
        ),
      ),
    );
  }

  Widget _buildItem(BuildContext context, _DrawerItem item, String currentRoute) {
    final isActive = currentRoute.startsWith(item.route);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 2),
      child: ListTile(
        leading: Icon(
          item.icon, 
          size: 22,
          color: isActive ? AppColors.primaryPrime : AppColors.textSecondary,
        ),
        title: Text(
          item.title,
          style: AppTextStyles.bodySemiBold.copyWith(
            color: isActive ? AppColors.primaryPrime : AppColors.textPrimary,
            fontSize: 14,
          ),
        ),
        selected: isActive,
        selectedTileColor: AppColors.primaryPrime,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 0),
        horizontalTitleGap: 12,
        onTap: () {
          Navigator.of(context).pop();
          item.push ? context.push(item.route) : context.go(item.route);
        },
      ),
    );
  }
}

/// The menu list with a visible scrollbar and a fade at the bottom while more items are below, so a long menu
/// reads as scrollable (QA 30 Nov: most items sat below the fold with no hint).
class _ScrollHintList extends StatefulWidget {
  const _ScrollHintList({required this.children});

  final List<Widget> children;

  @override
  State<_ScrollHintList> createState() => _ScrollHintListState();
}

class _ScrollHintListState extends State<_ScrollHintList> {
  final _controller = ScrollController();
  bool _more = false;

  void _update() {
    final more = _controller.hasClients && _controller.position.extentAfter > 1;
    if (more != _more) setState(() => _more = more);
  }

  @override
  void initState() {
    super.initState();
    _controller.addListener(_update);
    WidgetsBinding.instance.addPostFrameCallback((_) => _update());
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        NotificationListener<ScrollMetricsNotification>(
          onNotification: (_) {
            _update();
            return false;
          },
          child: Scrollbar(
            controller: _controller,
            thumbVisibility: true,
            child: ListView(
              controller: _controller,
              padding: const EdgeInsets.symmetric(vertical: AppSpacing.md, horizontal: AppSpacing.sm),
              children: widget.children,
            ),
          ),
        ),
        if (_more)
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            // Short: a 40px fade washed out the last visible item (Surveys) so it looked disabled.
            height: 14,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [AppColors.white.withValues(alpha: 0), AppColors.white],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _VersionFooter extends StatelessWidget {
  const _VersionFooter();

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<PackageInfo>(
      future: PackageInfo.fromPlatform(),
      builder: (context, snapshot) {
        final label = switch (snapshot.connectionState) {
          ConnectionState.done when snapshot.hasData =>
            'Version ${snapshot.data!.version} (${snapshot.data!.buildNumber})',
          ConnectionState.done => 'Version unavailable',
          _ => 'Loading version…',
        };
        return Padding(
          key: const ValueKey('custom_drawer_version_footer'),
          padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md, vertical: 4),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: AppFonts.body(fontSize: 11,
              fontWeight: FontWeight.w500,
              color: AppColors.textSecondary,
              letterSpacing: 0.3,
            ),
          ),
        );
      },
    );
  }
}
