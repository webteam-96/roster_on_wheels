import 'package:flutter/foundation.dart';

/// Whether the "Events and QR" module (key `events_qr`) is on for me in any of my clubs or districts.
///
/// Read from the module list my-context already carries (`memberMobileDashboard`: one group per club and
/// district, filtered by role and IsDefaultForMember), so no extra call. Until it is known it is false,
/// so the home tile stays hidden.
class EventsModuleStatus {
  EventsModuleStatus._();
  static final EventsModuleStatus instance = EventsModuleStatus._();

  static const moduleKey = 'events_qr';

  final ValueNotifier<bool> on = ValueNotifier(false);

  /// Updates [on] from a decoded my-context body.
  void updateFromMyContext(Map<String, dynamic> myContext) => on.value = moduleOnIn(myContext);

  /// True when any club or district group in my-context's `memberMobileDashboard` lists `events_qr`.
  static bool moduleOnIn(Map<String, dynamic> myContext) {
    final dash = myContext['memberMobileDashboard'];
    if (dash is! Map) return false;
    for (final groups in [dash['clubs'], dash['districts']]) {
      if (groups is! List) continue;
      for (final g in groups) {
        final modules = g is Map ? g['modules'] : null;
        if (modules is! List) continue;
        for (final m in modules) {
          if (m is Map && _norm('${m['moduleKey'] ?? ''}') == _norm(moduleKey)) return true;
        }
      }
    }
    return false;
  }

  // Same normalisation the dashboards use for module keys (case, spaces, _ and -).
  static String _norm(String k) => k.toLowerCase().replaceAll(RegExp(r'[\s_-]'), '');
}
