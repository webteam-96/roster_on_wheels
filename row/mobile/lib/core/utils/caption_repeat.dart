/// Whether a photo [caption] only repeats the page's [title] or [description] (QA N18 and finding 5,
/// 30 Nov: district events and projects showed the description again under the photo).
///
/// Compared after stripping HTML tags, trimming, collapsing whitespace and ignoring case. A caption
/// longer than [_minOverlap] characters also counts as a repeat when it is contained in the
/// description or contains it; shorter ones must match exactly, so "Day 1" is never hidden.
bool isRepeatCaption(String caption, {String? title, String? description}) {
  final c = _norm(caption);
  if (c.isEmpty) return false;
  final t = _norm(title ?? '');
  final d = _norm(description ?? '');
  if (c == t || c == d) return true;
  return c.length > _minOverlap && d.isNotEmpty && (d.contains(c) || c.contains(d));
}

const _minOverlap = 20;

String _norm(String s) => s
    .replaceAll(RegExp(r'<[^>]*>'), ' ')
    .replaceAll('&nbsp;', ' ')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim()
    .toLowerCase();
