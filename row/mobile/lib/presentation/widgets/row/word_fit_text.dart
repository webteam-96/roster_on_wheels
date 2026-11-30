import 'dart:math' as math;

import 'package:flutter/material.dart' hide Text;
import 'package:rotary_flutter_app/core/i18n/live_translator.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

/// A short label that wraps only between words: when its longest word (in the
/// member's language and text size) is wider than the space, the whole label
/// shrinks until that word fits, so "Announcements" never shows as
/// "Announcement / s" and no label is cut off with an ellipsis.
class RowWordFitText extends StatelessWidget {
  const RowWordFitText(
    this.text, {
    super.key,
    required this.style,
    this.maxLines = 2,
    this.textAlign,
  });

  final String text;
  final TextStyle style;
  final int maxLines;
  final TextAlign? textAlign;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, c) {
      final shown = TranslationScope.of(context, text);
      final fit = c.maxWidth.isFinite
          ? wordFitFactor(shown, style, c.maxWidth,
              MediaQuery.textScalerOf(context), Directionality.of(context))
          : 1.0;
      return Text(
        text,
        maxLines: maxLines,
        textAlign: textAlign,
        style: fit < 1
            ? style.copyWith(fontSize: (style.fontSize ?? 14) * fit)
            : style,
      );
    });
  }
}

/// The factor (at most 1) that makes the widest word of [text] fit [maxWidth].
double wordFitFactor(String text, TextStyle style, double maxWidth,
    TextScaler scaler, TextDirection dir) {
  var widest = 0.0;
  for (final word in text.split(RegExp(r'\s+'))) {
    if (word.isEmpty) continue;
    final tp = TextPainter(
      text: TextSpan(text: word, style: style),
      textDirection: dir,
      textScaler: scaler,
      maxLines: 1,
    )..layout();
    widest = math.max(widest, tp.width);
    tp.dispose();
  }
  // A hair under the exact ratio: glyph widths do not scale perfectly linearly.
  return widest <= maxWidth ? 1.0 : maxWidth / widest * 0.97;
}
