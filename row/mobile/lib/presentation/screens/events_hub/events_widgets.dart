import 'package:flutter/material.dart' hide Text;
import 'package:intl/intl.dart';

import 'package:rotary_flutter_app/core/i18n/live_translator.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/services/events_api.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/empty_state_widget.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/skeleton_list.dart';

/// The words shown for a failed Events call: Events down gets its own plain message.
String eventsErrorMessage(Object e) {
  final m = mapEventsError(e);
  if (m is EventsApiException && m.isUnavailable) return kEventsUnavailableMessage;
  return friendlyErrorMessage(m);
}

/// A translated fixed string for places that take a String, not a [Text] (hints, labels, snackbars).
String tr(BuildContext context, String text) => TranslationScope.of(context, text);

void showEventsSnack(BuildContext context, String message) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
}

/// Loads [load] and shows the four states every Events screen has: skeleton, error with retry, empty, success.
/// Pull to refresh reloads.
class EventsLoader<T> extends StatefulWidget {
  const EventsLoader({
    super.key,
    required this.load,
    required this.builder,
    required this.isEmpty,
    required this.emptyTitle,
    this.emptySubtitle,
    this.emptyIcon = Icons.event_busy_outlined,
    this.skeletonRows = 5,
  });

  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;
  final bool Function(T data) isEmpty;
  final String emptyTitle;
  final String? emptySubtitle;
  final IconData emptyIcon;
  final int skeletonRows;

  @override
  State<EventsLoader<T>> createState() => _EventsLoaderState<T>();
}

class _EventsLoaderState<T> extends State<EventsLoader<T>> {
  T? _data;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    if (_data == null) setState(() => _loading = true);
    try {
      final d = await widget.load();
      if (!mounted) return;
      setState(() {
        _data = d;
        _error = null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = eventsErrorMessage(e);
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return RowSkeletonList(rows: widget.skeletonRows);
    final d = _data;
    if (_error != null && d == null) return ErrorStateWidget(message: _error!, onRetry: _reload);
    if (d == null || widget.isEmpty(d)) {
      return RefreshIndicator(
        onRefresh: _reload,
        child: ListView(children: [
          const SizedBox(height: 40),
          EmptyStateWidget(title: widget.emptyTitle, subtitle: widget.emptySubtitle, icon: widget.emptyIcon),
        ]),
      );
    }
    return RefreshIndicator(onRefresh: _reload, child: widget.builder(context, d, _reload));
  }
}

String eventDateRange(DateTime? start, DateTime? end) {
  if (start == null) return '';
  final d = DateFormat('d MMM yyyy');
  if (end == null || DateUtils.isSameDay(start, end)) return d.format(start);
  return '${d.format(start)} - ${d.format(end)}';
}

/// An amount in whole currency units with its currency sign (Events sends the code, e.g. INR, USD).
String eventsMoney(num amount, String currency) =>
    NumberFormat.simpleCurrency(name: currency.isEmpty ? null : currency).format(amount);

String eventDateTime(DateTime? t) => t == null ? '' : DateFormat('d MMM, h:mm a').format(t);

/// One row of an Events list, in the app's card look.
class EventsTile extends StatelessWidget {
  const EventsTile({super.key, required this.title, this.subtitle, this.leading, this.trailing, this.onTap});
  final String title;
  final String? subtitle;
  final Widget? leading;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Card(
        margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 5),
        elevation: 0,
        color: AppColors.card,
        shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14), side: const BorderSide(color: AppColors.border)),
        child: ListTile(
          leading: leading,
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: subtitle == null || subtitle!.isEmpty ? null : Text(subtitle!),
          trailing: trailing ?? (onTap == null ? null : const Icon(Icons.chevron_right)),
          onTap: onTap,
        ),
      );
}

/// A status word as a small chip.
class EventsStatusChip extends StatelessWidget {
  const EventsStatusChip(this.status, {super.key});
  final String status;

  @override
  Widget build(BuildContext context) {
    final good = {'confirmed', 'active', 'paid', 'success', 'accepted'}.contains(status);
    final warn = {'pending', 'pending_payment', 'pending_approval', 'waitlisted'}.contains(status);
    final color = good ? AppColors.success : (warn ? AppColors.goldDark : AppColors.textSecondary);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(_label(status), style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }

  static String _label(String s) => switch (s) {
        'confirmed' => 'Confirmed',
        'pending_payment' => 'Payment pending',
        'pending_approval' => 'Awaiting approval',
        'pending' => 'Pending',
        'cancelled' => 'Cancelled',
        'rejected' => 'Rejected',
        'waitlisted' => 'Waitlisted',
        'active' => 'Active',
        'voided' => 'Voided',
        _ => s.isEmpty ? '-' : s[0].toUpperCase() + s.substring(1).replaceAll('_', ' '),
      };
}

/// Loads a cursor-paged list with "load more".
class EventsPagedList<T> extends StatefulWidget {
  const EventsPagedList({
    super.key,
    required this.loadPage,
    required this.itemBuilder,
    required this.emptyTitle,
    this.emptyIcon = Icons.inbox_outlined,
  });

  final Future<({List<T> items, String? next})> Function(String? cursor) loadPage;
  final Widget Function(BuildContext context, T item) itemBuilder;
  final String emptyTitle;
  final IconData emptyIcon;

  @override
  State<EventsPagedList<T>> createState() => _EventsPagedListState<T>();
}

class _EventsPagedListState<T> extends State<EventsPagedList<T>> {
  final _items = <T>[];
  String? _next;
  bool _loading = true;
  bool _more = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  Future<void> _load({bool reset = false}) async {
    setState(() {
      if (reset) _loading = _items.isEmpty;
      _more = !reset;
    });
    try {
      final p = await widget.loadPage(reset ? null : _next);
      if (!mounted) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(p.items);
        _next = p.next;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = eventsErrorMessage(e));
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _more = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const RowSkeletonList(rows: 6);
    if (_error != null && _items.isEmpty) return ErrorStateWidget(message: _error!, onRetry: () => _load(reset: true));
    if (_items.isEmpty) {
      return RefreshIndicator(
        onRefresh: () => _load(reset: true),
        child: ListView(children: [
          const SizedBox(height: 40),
          EmptyStateWidget(title: widget.emptyTitle, icon: widget.emptyIcon),
        ]),
      );
    }
    return RefreshIndicator(
      onRefresh: () => _load(reset: true),
      child: ListView.builder(
        padding: const EdgeInsets.symmetric(vertical: 8),
        itemCount: _items.length + (_next != null ? 1 : 0),
        itemBuilder: (context, i) {
          if (i < _items.length) return widget.itemBuilder(context, _items[i]);
          return Padding(
            padding: const EdgeInsets.all(12),
            child: Center(
              child: _more
                  ? const CircularProgressIndicator()
                  : TextButton(onPressed: () => _load(), child: const Text('Load more')),
            ),
          );
        },
      ),
    );
  }
}
