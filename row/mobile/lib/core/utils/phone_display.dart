/// A member's mobile as every screen shows it: "+1 2025550102" (country code, a space, the number), the bare
/// number when the country is unknown, or '' when there is no number. One formatter so the directory list and the
/// member detail always match.
String phoneWithCode(String? code, String? number) {
  final n = (number ?? '').trim();
  if (n.isEmpty) return '';
  final c = (code ?? '').replaceAll(RegExp(r'[^0-9]'), '');
  return c.isEmpty ? n : '+$c $n';
}
