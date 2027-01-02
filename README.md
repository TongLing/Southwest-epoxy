# Southwest Epoxy Flooring

A one-page welcome site built with Ruby on Rails and configured for MySQL. The page itself does not store or submit any data.

## Local setup

Install Ruby 3.2 or newer, Bundler, MySQL and the MySQL development headers. Start MySQL and configure your local credentials in `config/database.yml` or using `DATABASE_URL`, then run:

```sh
bundle install
bin/rails db:prepare
bin/rails server
```

Visit http://localhost:3000. The generated database configuration defaults to the local MySQL `root` user with no password; use your own credentials as needed. For production, set `DATABASE_URL` or `SOUTHWEST_EPOXY_DATABASE_PASSWORD` and the appropriate database connection settings.

Run the tests with `bin/rails test`. Contact information and lead collection can be added when those details and backend functionality are available.

## Orders API

Orders are stored in the MySQL `orders` table (`db/migrate/20261230055256_create_orders.rb`), which mirrors the schema of `Epoxy-orders/orders.db` and `Epoxy-orders/server.py`. The `Order` model (`app/models/order.rb`) uses the main database. The 14 orders from `orders.db` were copied once during setup. The SQLite file is no longer read by the Rails app.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/orders` | List orders sorted by order number. `?q=` filters by address, customer name, phone or order number (case-insensitive). |
| GET | `/api/orders/:order_number` | Get one order. |
| POST | `/api/orders` | Create an order, or overwrite it if the number exists. `photos_house_data` (a data URL) sets the photo, `""` removes it, and omitting it keeps the current photo. |
| GET | `/api/orders/:order_number/photo` | Serve the house photo. |
| GET | `/api/next-order-number` | Next number after the highest `2027…` order (starts at `2027001`). |

Orders also have these fields:

- `text_note`: optional free text, shown on the order card and image (up to 4 lines).
- `estimate_total`: optional amount from 0 up to 99,999,999.99, shown on the order card and image.
- `assign_to_name` / `assign_to_phone_number`: lists of the people registered for the job, at most 2. Phone numbers must have 10 digits; they are stored as digits and shown as `(xxx)-xxx-xxxx`. A confirmed job with an open spot shows "Register for job" on the list and detail pages. Registrations are added with `POST /api/orders/:order_number/registrations`, and saving the order form keeps them.
- `project_status`: `pending` (default), `estimate sent`, `confirmed`, `invoiced`, `paid complete` or `void`. Orders cannot be deleted; set the status to `void` instead. It is chosen on the create, edit or order detail page, and shown above the order number on the order card and image and on the All Orders list. A `POST /api/orders` without it keeps the current status.

### Order pages

The order UI is a port of the Python app in `Epoxy-orders/`:

| Path | Page |
| --- | --- |
| `/create` | Create order form with live card preview and Save as Image |
| `/orders/:order_number/edit` | Edit an existing order |
| `/search` | Search all orders, past and current, by address, customer name, phone or order number |
| `/orders` | Orders scheduled in 2027, newest order number first, with View (Save as Image and Edit are on the order detail page). The next job by scheduled date (Texas time, skipping `paid complete` and `void`) is shown as a larger highlighted card with how many more people it needs, its details, color, who registered for it and a register button (greyed out until the job is confirmed, or when the crew is full). "Show past orders" adds all other orders, including undated ones. |
| `/orders/:order_number` | Order detail card with Save as Image |

The page scripts and styles live in `public/epoxy/` (`order.js`, `order.css`). The color swatches and house image are copies of `Epoxy-orders/colors/` and `Epoxy-orders/house-elevation.webp`. Keep them in sync if the originals change.

Address autocomplete uses Geoapify. Set `GEOAPIFY_API_KEY` to enable it. Without the variable, the address field works as plain text.
