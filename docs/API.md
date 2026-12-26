# API

Base path `/api/v1`. JSON in and out. The browser session cookie authenticates; there are no API tokens. Amounts in **requests** are rupees with up to two decimals. Amounts in **responses** are integer paise in fields ending in `Paise` (and in totals from list endpoints), except `transactions/parse`, `imports/preview` and mentor suggestions, which return rupees ready for a form. Dates are `YYYY-MM-DD`. Request schemas: `src/lib/schemas.ts`.

Errors always have this shape, with `fields` present for validation problems:

```json
{ "error": { "code": "invalid", "message": "Enter an amount above zero", "fields": { "amount": "Enter an amount above zero" } } }
```

| Status | Meaning |
|---|---|
| 401 | Signed out, or wrong email or password |
| 403 | Request came from another site |
| 404 | Not found, or belongs to someone else (indistinguishable on purpose) |
| 409 | Email or name already used |
| 413, 415 | Too large, or not JSON |
| 422 | Validation failed |
| 429 | Rate limited; see `Retry-After` |

## Endpoints

| Method and path | Does |
|---|---|
| `GET /health` | Database check; 503 when unreachable. Public |
| `POST /auth/signup`, `/auth/login`, `/auth/demo` | Start a session. Public |
| `POST /auth/logout` | End this session |
| `POST /auth/password` | Change password, end other sessions |
| `DELETE /auth/sessions` | End all other sessions |
| `GET /transactions` | List. Query: `q`, `category`, `kind`, `from`, `to`, `sort`, `page` |
| `POST /transactions`, `PUT`, `DELETE /transactions/{id}` | Add, replace, delete |
| `POST /transactions/parse` | Read text such as `450 swiggy yesterday`; saves nothing |
| `GET /transactions/export` | CSV |
| `POST /imports/preview` | Parse CSV text, suggest categories, mark duplicates; saves nothing |
| `POST /imports`, `DELETE /imports/{id}` | Save reviewed rows; undo |
| `GET`, `POST /categories`, `PATCH /categories/{id}` | List, add, rename, regroup or archive |
| `GET /budgets?month=`, `PUT /budgets` | Status with month-end projection; set from a month on (0 removes) |
| `GET`, `POST /goals`, `PUT`, `DELETE /goals/{id}` | Savings goals |
| `POST /goals/{id}/contributions` | Put in (positive) or take out (negative) |
| `GET`, `POST /recurring`, `PATCH`, `DELETE /recurring/{id}` | Recurring payments, pause and resume |
| `GET`, `POST /debts`, `PUT`, `DELETE /debts/{id}` | Debts |
| `PATCH /profile` | Name, facts, preferences, language model consent |
| `GET /account/export`, `DELETE /account` | Download everything; delete everything (needs the password) |
| `POST /mentor/chat` | Ask a question; streams the answer |
| `GET`, `DELETE /mentor/conversations/{id}` | Read or delete a conversation |

## Mentor stream

`POST /mentor/chat` with `{ "question": "...", "conversationId": "optional" }` returns `text/event-stream`:

```text
data: {"type":"step","label":"Spending on Groceries"}

data: {"type":"answer","conversationId":"...","message":{"id":"...","content":"...","meta":{}}}
```

Steps arrive as records are read. The answer is sent whole, after its figures are checked. A failure sends one `{"type":"error"}` event.
