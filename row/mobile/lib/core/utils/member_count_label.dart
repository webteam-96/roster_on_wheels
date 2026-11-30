import '../i18n/live_translator.dart';

/// Shared formatter for a club's roster counts, used across the club/district
/// directories, the district clubs list, and the Find-a-Club detail tabs so
/// every surface reads identically.
///
/// The displayed "member count" is the REGULAR count (excludes honorary),
/// matching the web — the `ClubDto` contract states: "the regular member count
/// the UI shows is TotalMembers − HonoraryMembers". The honorary count is
/// appended as "· N honorary" only when there is at least one honorary member,
/// so clubs with none stay uncluttered.
///
/// - [total]: the roster size INCLUDING honorary (as `ClubDto` / `ClubListDto`
///   report `totalMembers`). Set [alreadyNet] = true when the source already
///   excludes honorary (e.g. the club-finder members endpoint's `memberCount`).
/// - [honorary]: the honorary count (null → 0).
/// - [shown]: while a search is on, how many members match; the label becomes "1 of 7 members".
String memberCountLabel({
  required int total,
  int? honorary,
  bool alreadyNet = false,
  int? shown,
}) {
  final hon = (honorary ?? 0) < 0 ? 0 : (honorary ?? 0);
  final regular = alreadyNet ? total : (total - hon).clamp(0, total);
  // Built at run time, so not in uiStrings: translate the words, keep the numbers.
  final t = LiveTranslator.instance.lookup;
  // A search is on: [shown] matches out of the whole roster (honorary included, as the search covers them).
  if (shown != null) {
    final all = regular + hon;
    return '$shown ${t('of')} $all ${t(all == 1 ? 'member' : 'members')}';
  }
  final base = '$regular ${t(regular == 1 ? 'member' : 'members')}';
  return hon > 0 ? '$base · $hon ${t('honorary')}' : base;
}
