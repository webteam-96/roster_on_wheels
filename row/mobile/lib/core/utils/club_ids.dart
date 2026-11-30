/// Some club rows hold the club's name in the Rotary ID column; only a positive number is a Rotary club ID.
String? realClubRotaryId(String? id) {
  final n = int.tryParse((id ?? '').trim());
  return n != null && n > 0 ? '$n' : null;
}

final _noZone = RegExp(r'^\s*(zone)?\s*0*\s*$', caseSensitive: false);

/// The zone name, or null for an empty or zero zone ("0", "Zone 0"), which means no zone was set.
String? realZoneName(String? zone) => zone == null || _noZone.hasMatch(zone) ? null : zone.trim();
