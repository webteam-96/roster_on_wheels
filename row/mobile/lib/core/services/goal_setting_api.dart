import '../constants/api_constants.dart';
import '../network/api_client.dart';
import '../../data/models/goal_setting_models.dart';

/// Mobile Goal Setting: the club/district goal ENTRY form used by Club and
/// District Admins to set their own targets. Reuses the same backend service as
/// the web via the mobile twin controller (`api/mobile/goal-setting`), which
/// gates entry on ordinary admin roles (not SuperAdmin), so a club/district
/// admin's mobile login can load and save these directly.
class GoalSettingApi {
  final ApiClient _api = ApiClient();

  /// All goal categories (Membership / TRF / Youth Service / Public Image …).
  Future<List<GoalCategory>> getCategories() async {
    final res = await _api.get<dynamic>(ApiConstants.goalCategories, fromJson: (j) => j);
    final list = res.data;
    if (list is! List) return const <GoalCategory>[];
    return list
        .whereType<Map>()
        .map((e) => GoalCategory.fromJson(e.cast<String, dynamic>()))
        .toList();
  }

  // ── Goal ENTRY: club ────────────────────────────────────────────────────

  /// Load one category's club goal form (metadata + current values). Returns
  /// null when the caller has no club-admin assignment (backend 404).
  Future<GoalCategoryForm?> getClubGoalForm(int categoryId,
      {int? yearId, int? clubId}) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalClubForm(categoryId, yearId: yearId, clubId: clubId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalCategoryForm.fromJson(data);
  }

  /// Save one category's club goals; returns the refreshed form.
  Future<GoalCategoryForm> saveClubGoalForm(
      int categoryId, SaveGoalEntriesRequest body, {int? clubId}) async {
    final res = await _api.post<Map<String, dynamic>>(
      ApiConstants.goalClubSave(categoryId, clubId: clubId),
      body: body.toJson(),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    if (!res.isSuccess || res.data == null) {
      throw Exception(res.error ?? 'Failed to save goals.');
    }
    return GoalCategoryForm.fromJson(res.data!);
  }

  // ── Goal ENTRY: district ────────────────────────────────────────────────

  /// Load one category's district goal form. Null when no district-admin
  /// assignment (backend 404).
  Future<GoalCategoryForm?> getDistrictGoalForm(int categoryId,
      {int? yearId, int? districtId}) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalDistrictForm(categoryId,
          yearId: yearId, districtId: districtId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalCategoryForm.fromJson(data);
  }

  /// Save one category's district goals; returns the refreshed form.
  Future<GoalCategoryForm> saveDistrictGoalForm(
      int categoryId, SaveGoalEntriesRequest body, {int? districtId}) async {
    final res = await _api.post<Map<String, dynamic>>(
      ApiConstants.goalDistrictSave(categoryId, districtId: districtId),
      body: body.toJson(),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    if (!res.isSuccess || res.data == null) {
      throw Exception(res.error ?? 'Failed to save goals.');
    }
    return GoalCategoryForm.fromJson(res.data!);
  }

  // -- Locks ---------------------------------------------------------------

  /// Lock or unlock one category's club goals for the year.
  Future<GoalLockStatus> setClubLock(
          int categoryId, int yearId, int clubId, bool locked) =>
      _setLock(ApiConstants.goalClubLock(categoryId, yearId, clubId, locked));

  /// Lock or unlock one category's district goals for the year.
  Future<GoalLockStatus> setDistrictLock(
          int categoryId, int yearId, int districtId, bool locked) =>
      _setLock(ApiConstants.goalDistrictLock(categoryId, yearId, districtId, locked));

  Future<GoalLockStatus> _setLock(String url) async {
    final res = await _api.post<Map<String, dynamic>>(
      url,
      body: const {},
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    if (!res.isSuccess || res.data == null) {
      throw Exception(res.error ?? 'Failed to update lock.');
    }
    return GoalLockStatus.fromJson(res.data!);
  }

  // -- District messages (District Admin / DG to the Super Admin) ----------

  /// One district's thread for a category. For a reader this GET also marks it
  /// read on the server.
  Future<GoalDistrictMessages?> getDistrictMessages(
      int categoryId, int districtId, int yearId) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalDistrictMessages(categoryId, districtId, yearId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalDistrictMessages.fromJson(data);
  }

  /// Post to the thread. The server answers 403 unless the caller is that
  /// district's District Admin or DG, and 400 for empty or over 4,000 characters.
  Future<GoalComment> postDistrictMessage(
      int categoryId, int districtId, int yearId, String text) async {
    final res = await _api.post<Map<String, dynamic>>(
      ApiConstants.goalDistrictMessages(categoryId, districtId, yearId),
      body: {'commentText': text},
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    if (!res.isSuccess || res.data == null) {
      throw Exception(res.error ?? 'Failed to send the message.');
    }
    return GoalComment.fromJson(res.data!);
  }

  // -- Month-wise forms and the quarterly / month-wise target split --------

  /// The month-wise form of the caller's own club. Null when the server has
  /// nothing for the category (404): normal for an annual-only category.
  Future<GoalMonthlyForm?> getClubMonthlyForm(int categoryId,
      {int? yearId, int? clubId}) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalMonthlyClubForm(categoryId, yearId: yearId, clubId: clubId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalMonthlyForm.fromJson(data);
  }

  /// District twin of [getClubMonthlyForm].
  Future<GoalMonthlyForm?> getDistrictMonthlyForm(int categoryId,
      {int? yearId, int? districtId}) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalMonthlyDistrictForm(categoryId,
          yearId: yearId, districtId: districtId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalMonthlyForm.fromJson(data);
  }

  /// Save a quarterly or month-wise split of the YEARLY target. The server
  /// refuses a split that does not add up and says which metric is wrong and by
  /// how much, so callers show its message. Returns the re-read form.
  Future<GoalMonthlyForm> saveTargetSplit({
    required bool isDistrict,
    required int categoryId,
    required int yearId,
    required String period,
    required List<Map<String, dynamic>> fields,
    int? clubId,
    int? districtId,
  }) async {
    final url = isDistrict
        ? ApiConstants.goalTargetSplitDistrict(categoryId, districtId: districtId)
        : ApiConstants.goalTargetSplitClub(categoryId, clubId: clubId);
    final res = await _api.post<Map<String, dynamic>>(
      url,
      body: {'yearId': yearId, 'period': period, 'fields': fields},
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    if (!res.isSuccess || res.data == null) {
      throw Exception(res.error ?? 'Could not save the split.');
    }
    return GoalMonthlyForm.fromJson(res.data!);
  }

  // -- Read-only matrices --------------------------------------------------

  /// Every club of the district for one category: the goal columns plus each
  /// club's RAG band and active-member count.
  Future<GoalClubMatrix?> getDistrictClubsMatrix(
      int categoryId, int districtId, int yearId) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalDistrictClubsMatrix(categoryId, districtId, yearId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalClubMatrix.fromJson(data);
  }

  /// The same clubs month by month, for one metric at a time.
  Future<GoalClubMonthlyMatrix?> getDistrictClubsMonthlyMatrix(
      int categoryId, int districtId, int yearId) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalDistrictClubsMonthlyMatrix(categoryId, districtId, yearId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalClubMonthlyMatrix.fromJson(data);
  }

  /// Districts of one zone as rows, every category side by side, with a total
  /// row. The server answers Super Admin only (an empty matrix otherwise).
  Future<GoalDistrictSummaryMatrix?> getDistrictSummaryMatrix(
      int zoneId, int yearId) async {
    final res = await _api.get<Map<String, dynamic>>(
      ApiConstants.goalDistrictSummaryMatrix(zoneId, yearId),
      fromJson: (j) => (j as Map).cast<String, dynamic>(),
    );
    final data = res.data;
    return data == null ? null : GoalDistrictSummaryMatrix.fromJson(data);
  }
}
