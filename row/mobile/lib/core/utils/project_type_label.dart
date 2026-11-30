/// Readable label for a project's stored type ("one_time", "ongoing_repeat"); null when it has none.
String? projectTypeLabel(Object? raw) {
  final v = (raw ?? '').toString().trim().toLowerCase();
  if (v.isEmpty) return null;
  return v == 'one_time' ? 'One-time project' : 'Ongoing project';
}
