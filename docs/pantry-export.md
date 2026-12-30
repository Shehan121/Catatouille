# Pantry export format

**Your data > Export pantry** (or `GET /api/export`) returns a JSON file:

```json
{
  "format": "catatouille-pantry",
  "version": 1,
  "exportedAt": "2026-12-30T00:00:00.000Z",
  "items": [
    { "name": "Milk", "amount": "1 l", "category": "Dairy", "useBy": "2027-01-04" },
    { "name": "Rice", "amount": "1 kg", "category": "Pantry", "useBy": null }
  ],
  "equipment": ["Oven"]
}
```

| Field | Rule |
| --- | --- |
| `format`, `version` | Must be exactly `catatouille-pantry` and `1` |
| `exportedAt` | Optional and informational |
| `items` | At most 5,000 entries |
| `items[].name` | 1 to 120 characters |
| `items[].amount` | 1 to 80 characters |
| `items[].category` | One of the names in `server/src/categories.ts` |
| `items[].useBy` | A real `YYYY-MM-DD` date, or `null` |
| `equipment` | Enabled equipment names from `server/src/catalog.ts` |

Unknown fields are rejected. Files are limited to 2 MB.

## Importing

`POST /api/import` adds the items to the pantry and **replaces** the equipment
settings. It is all or nothing: every write happens in one transaction.

- Invalid entries return `400` with an `issues` list. `items.0` is the first item.
- An item is a duplicate when its name and amount (ignoring case), category and
  use-by date match an item in the pantry or an earlier one in the file.
  Duplicates return `409` with a `duplicates` list and nothing is written.
- After reviewing them, repeat the request with `?duplicates=skip` to leave them
  out, or `?duplicates=keep` to import every item.

## What it is not

The export is a portable copy, not a full backup. Item ids, timestamps, the
food history, the reminder lead time and the shopping list are not included. To protect the whole database, back up the SQLite
file.
