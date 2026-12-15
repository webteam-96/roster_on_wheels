# Areas of focus

Super Admin keeps the list of areas of focus that project forms offer, per avenue of service.

## Sub-features

- `aof-add` adds an entry to the chosen avenue.
- `aof-delete` removes it after a confirmation.

## How to get to it (user POV)

- Super Admin settings, `Areas of focus`.
- Direct page: `/settings/area-of-focus`.

## Driving it with row_verify

Preconditions: `V login super_admin`.

- **Add.** `V pw super_admin goto /settings/area-of-focus`, then
  `V pw super_admin click "getByRole('button', { name: 'Add Area of Focus' })"`. Fill and save:
  `V pw super_admin fill "getByPlaceholder('e.g. Disease Prevention')" "VERIFY focus"`, then
  `V pw super_admin click "getByRole('dialog').getByRole('button', { name: 'Add', exact: true })"`. The row `VERIFY focus` appears under `Community Service`, behind a success message. `V proof super_admin aof-add`, then close the message:
  `V pw super_admin click "getByRole('alertdialog').getByRole('button')"`.
- **Second view.** `V sql "SELECT * FROM area_of_focus_master ORDER BY 1 DESC LIMIT 1"`.
- **Delete.** `V pw super_admin click "getByRole('button', { name: 'Delete VERIFY focus' })"`, then
  `V pw super_admin click "getByRole('alertdialog').getByRole('button', { name: 'Delete' })"`. The row is gone.

## Gotchas

- The success message covers the page. Until it is closed, the row's buttons "do not match any elements".
- The list shows one avenue at a time. `Community Service` is pressed when the page opens.
- Other master data pages under `/settings` follow the same pattern, but some `Delete` actions only make the entry inactive.
