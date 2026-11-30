final _twoCaps = RegExp('[A-Z]{2}');

/// Several words typed in capitals ("PEACE BUILDING AND CONFLICT PREVENTION") in sentence case, so data reads like
/// the text around it. Mixed case and single words (acronyms such as "WASH") stay as entered.
String sentenceCaseIfAllCaps(String s) {
  final t = s.trim();
  if (!t.contains(' ') || !_twoCaps.hasMatch(t) || t != t.toUpperCase()) return s;
  final lower = t.toLowerCase();
  return lower[0].toUpperCase() + lower.substring(1);
}
