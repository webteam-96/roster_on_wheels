import 'dart:io';
import 'package:rotary_flutter_app/core/i18n/live_translator.dart';

import 'package:flutter/material.dart' hide Text;
import 'package:flutter_contacts/flutter_contacts.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

import '../../../data/models/rotarian_model.dart';

/// Share / Save-to-contacts for a member card, used by Find a Rotarian and the club Directory member detail so
/// both offer the same actions. The contact carries name, mobile(s), email, the club (organization) and the
/// classification (job title).

/// The two app-bar buttons, or none when there is nothing to share (details hidden or no phone/email).
List<Widget> rotarianContactActions(BuildContext context, RotarianProfile m,
    {required String classification, required String clubName}) {
  final hasContact = (m.primaryMobile ?? '').isNotEmpty ||
      (m.secondaryMobile ?? '').isNotEmpty ||
      (m.email ?? '').isNotEmpty;
  if (!m.isPersonalDetailsVisible || !hasContact) return const [];
  return [
    IconButton(
      tooltip: TranslationScope.of(context, 'Share contact'),
      icon: const Icon(Icons.ios_share_rounded, color: Colors.white),
      onPressed: () => shareRotarianContact(context, m,
          classification: classification, clubName: clubName),
    ),
    IconButton(
      tooltip: 'Save to contacts',
      icon: const Icon(Icons.person_add_alt_1_rounded, color: Colors.white),
      onPressed: () => saveRotarianContact(context, m,
          classification: classification, clubName: clubName),
    ),
  ];
}

void _toast(BuildContext context, String msg) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
}

// Split a full name into (given, family) on the LAST whitespace — matches the
// dominant Indian-name convention; single-word names keep family empty.
(String, String) _splitName(String name) {
  final t = name.trim();
  final last = t.lastIndexOf(RegExp(r'\s+'));
  if (last > 0) {
    return (t.substring(0, last).trim(), t.substring(last).trim());
  }
  return (t, '');
}

String _telDigits(String? code, String? number) {
  final n = (number ?? '').replaceAll(RegExp(r'[^0-9]'), '');
  if (n.isEmpty) return '';
  final c = (code ?? '').replaceAll(RegExp(r'[^0-9]'), '');
  return c.isNotEmpty ? '+$c$n' : n;
}

// vCard 3.0 reserves , ; \ and newlines as separators (RFC 2426).
String _escapeVcard(String v) => v
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\n', '\\n');

String _buildVCard(RotarianProfile m,
    {required String classification, required String clubName}) {
  final (given, family) = _splitName(m.memberName);
  final primary = _telDigits(m.primaryPhoneCode, m.primaryMobile);
  final secondary = _telDigits(m.secondaryPhoneCode, m.secondaryMobile);
  final email = (m.email ?? '').trim();
  final lines = <String>[
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:${_escapeVcard(family)};${_escapeVcard(given)};;;',
    'FN:${_escapeVcard(m.memberName.trim())}',
    if (primary.isNotEmpty) 'TEL;TYPE=CELL:$primary',
    if (secondary.isNotEmpty) 'TEL;TYPE=CELL:$secondary',
    if (email.isNotEmpty) 'EMAIL:${_escapeVcard(email)}',
    if (clubName.isNotEmpty) 'ORG:${_escapeVcard(clubName)}',
    if (classification.isNotEmpty) 'TITLE:${_escapeVcard(classification)}',
    'END:VCARD',
  ];
  return lines.join('\r\n');
}

/// Share the member's details out via the OS share sheet as a .vcf file.
Future<void> shareRotarianContact(BuildContext context, RotarianProfile m,
    {required String classification, required String clubName}) async {
  try {
    final vcard =
        _buildVCard(m, classification: classification, clubName: clubName);
    final dir = await getTemporaryDirectory();
    final safe = m.memberName.replaceAll(RegExp(r'[^A-Za-z0-9]+'), '_');
    final file = File('${dir.path}/${safe.isEmpty ? 'contact' : safe}.vcf');
    await file.writeAsString(vcard);
    if (!context.mounted) return;
    // iOS requires a non-zero source rect for the share popover.
    final box = context.findRenderObject() as RenderBox?;
    final origin = (box != null && box.hasSize)
        ? box.localToGlobal(Offset.zero) & box.size
        : const Rect.fromLTWH(0, 0, 1, 1);
    await Share.shareXFiles(
      [XFile(file.path, mimeType: 'text/vcard')],
      subject: m.memberName,
      sharePositionOrigin: origin,
    );
  } catch (_) {
    if (context.mounted) _toast(context, 'Could not share contact.');
  }
}

/// Save the member to the device address book (needs contacts permission).
Future<void> saveRotarianContact(BuildContext context, RotarianProfile m,
    {required String classification, required String clubName}) async {
  try {
    final status =
        await FlutterContacts.permissions.request(PermissionType.write);
    if (!context.mounted) return;
    if (status != PermissionStatus.granted &&
        status != PermissionStatus.limited) {
      _toast(context, 'Contacts permission denied.');
      return;
    }
    final (given, family) = _splitName(m.memberName);
    final primary = _telDigits(m.primaryPhoneCode, m.primaryMobile);
    final secondary = _telDigits(m.secondaryPhoneCode, m.secondaryMobile);
    final email = (m.email ?? '').trim();
    final contact = Contact(
      name: Name(first: given, last: family),
      phones: [
        if (primary.isNotEmpty) Phone(number: primary),
        if (secondary.isNotEmpty) Phone(number: secondary),
      ],
      emails: [if (email.isNotEmpty) Email(address: email)],
      organizations: [
        if (clubName.isNotEmpty || classification.isNotEmpty)
          Organization(
            name: clubName.isEmpty ? null : clubName,
            jobTitle: classification.isEmpty ? null : classification,
          ),
      ],
    );
    await FlutterContacts.create(contact);
    if (!context.mounted) return;
    _toast(context, 'Saved to contacts.');
  } catch (_) {
    if (context.mounted) _toast(context, 'Could not save contact.');
  }
}
