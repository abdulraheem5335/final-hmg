<h1 align="center">
  <img src="docs/images/header.png" alt="HMG by Salman: men's grooming in Sargodha, booked online" width="760">
</h1>

<p align="center">
  The booking website and admin panel for HMG by Salman, a men's grooming salon with five branches in Sargodha.
</p>

<p align="center">
  <a href="#get-started">Get started</a> ·
  <a href="#before-you-launch">Before you launch</a> ·
  <a href="#deploy">Deploy</a> ·
  <a href="docs/technical-notes.md">Technical notes</a>
</p>

| Customers book here | Staff manage it here |
| --- | --- |
| <img src="docs/images/booking.png" alt="Picking a time on the booking page" width="400"> | <img src="docs/images/admin.png" alt="Admin dashboard with demo bookings" width="400"> |

## What it does

**For customers**

- Book in six short steps: branch, services, date, time, details, confirm. No account needed.
- See which times are free before picking one.
- Check a booking later with its number and phone number.

**For the salon**

- Confirm, reschedule or cancel bookings, from a list or a calendar.
- See each customer's past visits.
- Edit services, prices, branches, photos and FAQs without touching code.
- The owner sees every branch. A branch admin sees only their own.

## Get started

You need [Node.js](https://nodejs.org) 18 or newer and a MongoDB database, either [on your computer](https://www.mongodb.com/docs/manual/installation/) or free on [Atlas](https://www.mongodb.com/atlas).

**1. Get the code**

```bash
git clone https://github.com/abdulraheem5335/final-hmg.git
cd final-hmg
npm install --prefix server
```

**2. Add your settings**

```bash
cp server/.env.example server/.env
```

Open `server/.env` and fill in these three. The rest can stay as they are.

| Setting | What to put |
| --- | --- |
| `MONGODB_URI` | The address of your database |
| `JWT_SECRET` | A long random string |
| `JWT_REFRESH_SECRET` | A different long random string |

To make a random string, run this once for each:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**3. Add the demo data and start**

```bash
npm run seed
npm run dev
```

The site is now at [localhost:5000](http://localhost:5000) and the admin panel at [localhost:5000/admin/login.html](http://localhost:5000/admin/login.html). `npm run seed` prints the logins it creates: one for the owner and one for each branch.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the site and restarts it when server code changes |
| `npm start` | Starts the site normally |
| `npm test` | Runs the tests (no database needed) |
| `npm run seed` | Adds the branches, services, logins and demo data |
| `npm run seed:destroy` | Empties the database |

> [!WARNING]
> `npm run seed:destroy` also deletes real bookings, customers and logins. Only the site settings are kept. Never run it on the live database.

## Before you launch

The branches are real, but a lot of the other content is there for testing. Go through this first:

- [ ] Set your own `SEED_ADMIN_PASSWORD` and `SEED_BRANCH_ADMIN_PASSWORD` **before** seeding the live database. There is no "change password" page yet.
- [ ] Remove the demo data. Reviews can be deleted in the admin panel, but demo bookings and customers have to be deleted in the database itself.
- [ ] Confirm every service, price and duration.
- [ ] Check the opening hours of each branch, and add City Branch's phone number and address.
- [ ] Add the real WhatsApp number and contact details in Settings.
- [ ] Finish the FAQ answers marked `PLACEHOLDER`.
- [ ] Replace the stock gallery photos with real ones.

## Deploy

The site, admin panel and API all run as one Node app, and there is nothing to build.

The repo includes a [render.yaml](render.yaml) for [Render](https://render.com). Choose **New → Blueprint**, pick this repo, and fill in the values it asks for. On any other host, set the same values as in `server/.env`, change `NODE_ENV` to `production`, and run `npm start`.

A new database starts empty. To fill it, run `npm run seed` once on your computer with `MONGODB_URI` pointing to the live database.

## What's where

```text
public/   The website customers see
admin/    The admin panel
server/   The API, database models, seed script and tests
docs/     Technical notes and the images used here
```

It's plain HTML, CSS and JavaScript on the front, with Express and MongoDB behind it. For the API, user roles and how booking works, read the [technical notes](docs/technical-notes.md).
