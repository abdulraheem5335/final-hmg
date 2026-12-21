# Technical notes

Extra detail for anyone working on the code. To run the project, start with the [README](../README.md).

## How booking works

1. The booking page asks the server which times are free for the chosen branch, date and services.
2. The server works this out from the branch's opening hours, the bookings already made and how long the services take. The logic is in [slotGenerator.js](../server/src/utils/slotGenerator.js).
3. When the customer confirms, the server checks everything again, so a time someone else has just taken is refused. See [checkSlotConflict.js](../server/src/utils/checkSlotConflict.js).
4. The booking starts as `pending` until the salon confirms it. After that it can be `confirmed`, `completed`, `cancelled` or `no_show`.

Dates are saved as `YYYY-MM-DD` and times as `HH:MM`, in Pakistan time. This way the server's own timezone never changes a booking.

Customer records are made from bookings. When a booking is added or changed, [customerStats.js](../server/src/utils/customerStats.js) updates that customer's visits and total spent.

## User roles

| Role | Who it's for | What they can do |
| --- | --- | --- |
| `superadmin` | The owner | Everything, in every branch |
| `admin` | A branch admin | Bookings, calendar and customers of their own branch, plus its hours, phone and WhatsApp number |
| `staff` | Branch staff | Same as `admin`, but can't delete bookings. The seed script doesn't create one |

The server checks the role on every request. A branch admin can't see another branch by changing the URL. The rules are in [branchScope.js](../server/src/utils/branchScope.js).

A customer who has visited two branches has one record, but each branch admin sees only the visits to their own branch.

## API

Every address starts with `/api`.

**Who** means: **Public** is anyone, **Admin** is anyone signed in (limited to their own branch), and **Owner** is `superadmin` only.

| Address | Method | Who |
| --- | --- | --- |
| `/health` | GET | Public |
| `/auth/login`, `/auth/logout`, `/auth/refresh` | POST | Public |
| `/auth/me` | GET | Admin |
| `/services`, `/branches`, `/gallery`, `/reviews`, `/faqs` | GET | Public |
| `/services`, `/branches`, `/gallery`, `/reviews`, `/faqs` | POST | Owner |
| `/services/:id`, `/branches/:id` | GET | Public |
| `/services/:id`, `/gallery/:id`, `/reviews/:id`, `/faqs/:id` | PATCH, DELETE | Owner |
| `/branches/:id` | PATCH | Admin (own branch, some fields) |
| `/branches/:id` | DELETE | Owner |
| `/availability?branch=&date=&services=` | GET | Public |
| `/bookings` | POST | Public |
| `/bookings` | GET | Admin |
| `/bookings/lookup` | POST | Public |
| `/bookings/:id` | GET, PATCH | Admin |
| `/bookings/:id` | DELETE | Admin (not `staff`) |
| `/bookings/:id/reschedule` | PATCH | Admin |
| `/customers`, `/customers/:id` | GET | Admin |
| `/dashboard/overview`, `/dashboard/notifications` | GET | Admin |
| `/dashboard/notifications/:id/read`, `/dashboard/notifications/read-all` | PATCH | Admin |
| `/settings` | GET | Public |
| `/settings` | PATCH | Owner |
| `/settings/admin` | GET | Owner |
| `/uploads/image` | POST | Owner |

Deleting a service or branch only hides it, so old bookings keep their details.

Errors always look like this:

```json
{ "success": false, "error": { "message": "What went wrong", "code": "ERROR_CODE" } }
```

## Security

- Passwords are hashed with bcrypt, and an account locks for a while after several wrong tries.
- Logins are kept in httpOnly cookies, which page scripts can't read.
- Login, booking and booking lookup have limits on how often they can be used.
- All input is checked with Zod before it reaches the database.
- Secrets stay in `server/.env`, which git ignores.

## Image uploads

Uploading photos needs a [Cloudinary](https://cloudinary.com) account and the three `CLOUDINARY_` settings in `server/.env`. Without them, you can still add a photo by pasting its link.

## Updating an older database

If your database is from before branch admins were added, run this once so older customers show up for the right branch:

```bash
npm run migrate:customer-branches
```
