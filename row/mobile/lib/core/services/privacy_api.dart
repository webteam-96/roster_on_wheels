import '../network/api_client.dart';
import '../network/api_exceptions.dart';

/// Member privacy calls (ROW WS7, `api/privacy`), the app's twin of the web
/// ConsentGate and member export. Inert unless the brand sets `privacy.enabled`.
class PrivacyApi {
  PrivacyApi({ApiClient? api}) : _api = api ?? ApiClient();
  final ApiClient _api;

  /// The policy version the member must accept now, or null when nothing is required.
  Future<String?> requiredPolicyVersion() async {
    final res = await _api.get<Map<String, dynamic>>('/api/privacy/consent', fromJson: (j) => j as Map<String, dynamic>);
    final d = res.data;
    if (!res.isSuccess || d == null || d['required'] != true) return null;
    final v = d['policyVersion']?.toString() ?? '';
    return v.isEmpty ? null : v;
  }

  Future<bool> acceptConsent(String policyVersion, String language) async {
    final res = await _api.post<dynamic>('/api/privacy/consent',
        body: {'policyVersion': policyVersion, 'language': language, 'channel': 'app'});
    return res.isSuccess;
  }

  Future<bool> withdrawConsent() async => (await _api.post<dynamic>('/api/privacy/consent/withdraw')).isSuccess;

  /// Builds the member's data export; returns the download link (valid 7 days) or null.
  Future<String?> exportMyData(int memberId) async {
    final res = await _api.post<Map<String, dynamic>>('/api/privacy/members/$memberId/export',
        fromJson: (j) => j as Map<String, dynamic>);
    final url = res.data?['downloadUrl']?.toString() ?? '';
    return res.isSuccess && url.isNotEmpty ? url : null;
  }

  /// Asks the member's admins to delete their account (`POST api/privacy/me/erase-request`); a second call
  /// returns the open request. Returns when it was asked for. Throws [ApiException] (404: the API is older
  /// or privacy is off).
  Future<DateTime?> requestAccountDeletion() async {
    final res = await _api.post<Map<String, dynamic>>('/api/privacy/me/erase-request',
        fromJson: (j) => j as Map<String, dynamic>);
    return DateTime.tryParse(res.data?['requestedAt']?.toString() ?? '');
  }

  /// When the member's open deletion request was made, or null when there is none (or the API has no such route).
  Future<DateTime?> pendingAccountDeletion() async {
    try {
      final res = await _api.get<Map<String, dynamic>>('/api/privacy/me/erase-request',
          fromJson: (j) => j as Map<String, dynamic>);
      final r = res.data?['request'];
      return r is Map ? DateTime.tryParse(r['requestedAt']?.toString() ?? '') : null;
    } on NotFoundException {
      return null;
    }
  }
}
