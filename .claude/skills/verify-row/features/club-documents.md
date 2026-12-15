# Club documents

A club admin uploads a document with a publish and an expiry time, sees it in the club's list, and deletes it.

## Sub-features

- `doc-add` adds a document with a file.
- `doc-validate` refuses a form with a missing time.
- `doc-delete` removes it after a confirmation.
- `doc-tenant` an admin of another club cannot read the list.

## How to get to it (user POV)

- Club dashboard, Communication, Documents.
- Direct page: `/clubs/31753/documents`, then the `Add document` button.

## Driving it with row_verify

Preconditions: `V login club_admin`. `up` has put a small `verify.pdf` in the run folder.

- **Open the form.** `V pw club_admin goto /clubs/31753/documents`, then
  `V pw club_admin click "getByRole('button', { name: 'Add document' })"`. The heading reads `Add Document`.
- **Fill it.** `V pw club_admin fill "getByPlaceholder('Document title')" "VERIFY doc"`;
  `V pw club_admin click "getByRole('button', { name: 'Upload file' })"` then `V pw club_admin upload verify.pdf`;
  `V pw club_admin fill "getByPlaceholder('dd/mm/yyyy').first()" "<tomorrow>"`;
  `V pw club_admin fill "getByPlaceholder('dd/mm/yyyy').nth(1)" "<in 30 days>"`. `verify.pdf` shows under Attachment.
- **Missing time.** `V pw club_admin click "getByRole('button', { name: 'Save Document' })"`. An `alertdialog` named `Error`
  appears and nothing is saved. Close it: `V pw club_admin click "getByRole('alertdialog').getByRole('button')"`.
- **Save.** `V pw club_admin fill "locator('input[type=time]').first()" "10:00"`, the same with `.nth(1)`,
  `V proof club_admin documents-1-form`, then `Save Document` again. After about 2 seconds the list opens with a row
  `VERIFY doc`, status `Unpublished`. `V proof club_admin documents-2-listed`.
- **Second view.** `V sql "SELECT Title, FilePath, PublishDateTime, isdeleted FROM club_documents WHERE Title = 'VERIFY doc'"`
  has the row, and the file named in `FilePath` exists under
  `_local/verify/run/content/wwwroot/Documents/documentsafe/Group31753/`.
- **Delete.** `V pw club_admin click "getByRole('button', { name: 'Delete VERIFY doc' })"`, then
  `V pw club_admin click "getByRole('alertdialog').getByRole('button', { name: 'Delete' })"`. The row is gone and the SQL
  above shows `isdeleted` 1.
- **Other club.** `V api club_admin GET /api/clubs/31766/documents` answers 403.

## Gotchas

- Dates are typed as dd/mm/yyyy. A publish time in the past is refused.
- Times are typed in the browser's zone and stored in UTC, so the SQL value differs from the form. That is correct.
- `upload` works only right after `Upload file` was clicked, and only with files in the run folder.
- Do not use club 1 for the refusal: this club admin is also a member there and may read its documents.
- The push message for a new document is off here and not proven.
