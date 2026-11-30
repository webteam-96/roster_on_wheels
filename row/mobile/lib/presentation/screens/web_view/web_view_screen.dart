import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/skeleton_list.dart';
import 'package:flutter/material.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_colors.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';

class WebViewScreen extends StatefulWidget {
  final String url;
  final String title;

  const WebViewScreen({super.key, required this.url, required this.title});

  @override
  State<WebViewScreen> createState() => _WebViewScreenState();
}

class _WebViewScreenState extends State<WebViewScreen> {
  InAppWebViewController? _webViewController;
  bool _isLoading = true;
  bool _failed = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: CustomAppBar(
        title: widget.title,
        onBack: () async {
          if (await _webViewController?.canGoBack() ?? false) {
            _webViewController?.goBack();
          } else {
            if (context.mounted) context.pop();
          }
        },
      ),
      body: Stack(
        children: [
          InAppWebView(
            initialUrlRequest: URLRequest(url: WebUri(widget.url)),
            gestureRecognizers: {
              Factory<VerticalDragGestureRecognizer>(
                  () => VerticalDragGestureRecognizer()),
              Factory<HorizontalDragGestureRecognizer>(
                  () => HorizontalDragGestureRecognizer()),
              Factory<ScaleGestureRecognizer>(
                  () => ScaleGestureRecognizer()),
            },
            initialSettings: InAppWebViewSettings(
              javaScriptEnabled: true,
              mediaPlaybackRequiresUserGesture: false,
              allowsInlineMediaPlayback: true,
              useWideViewPort: true,
              loadWithOverviewMode: true,
              supportZoom: true,
            ),
            onWebViewCreated: (controller) {
              _webViewController = controller;
            },
            onLoadStart: (controller, url) {
              if (mounted) setState(() { _isLoading = true; _failed = false; });
            },
            // Content is on screen well before every script and image has loaded (rotary.org took ~10 s).
            onPageCommitVisible: (controller, url) {
              if (mounted) setState(() => _isLoading = false);
            },
            onLoadStop: (controller, url) {
              if (mounted) setState(() => _isLoading = false);
            },
            onReceivedError: (controller, request, error) {
              // A failed image or script must not replace a page that loaded.
              if (request.isForMainFrame == false) return;
              if (mounted) setState(() { _isLoading = false; _failed = true; });
            },
          ),
          if (_isLoading)
            const ColoredBox(color: AppColors.background, child: SizedBox.expand(child: RowSkeletonList(rows: 8))),
          if (_failed)
            ColoredBox(
              color: AppColors.background,
              child: SizedBox.expand(
                child: ErrorStateWidget(
                  message: 'Could not load this page. Check your connection and try again.',
                  onRetry: () {
                    setState(() { _failed = false; _isLoading = true; });
                    _webViewController?.reload();
                  },
                ),
              ),
            ),
        ],
      ),
    );
  }
}
