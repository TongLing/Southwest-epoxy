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
