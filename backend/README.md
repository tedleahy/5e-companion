# README

This README would normally document whatever steps are necessary to get the
application up and running.

Things you may want to cover:

* Ruby version

* System dependencies

* Configuration

* Database creation

* Database initialization

* How to run the test suite

* Services (job queues, cache servers, search engines, etc.)

* Deployment instructions

* ...

## PostgreSQL client tools

Put PostgreSQL 18's `pg_dump` and `psql` on your PATH for local setup, migrations
and tests. Rails uses them to dump and load `db/structure.sql`, which preserves
the selective foreign-key actions on character effects.

Commit `db/structure.sql` as Rails generates it, including the blank line at
the end of the file. `git diff --check` can flag this generated blank line.
Run `env mise exec -- bin/rails db:schema:dump` from `backend/` to regenerate
the dump after applying migrations.

## Running on the tailnet

`bin/dev` listens on 127.0.0.1, so a phone can't reach it. To open the app on a
phone over Tailscale, listen on this computer's Tailscale address instead:

```
bin/dev -b "$(tailscale ip -4)"
```

Don't bind to 0.0.0.0. That exposes the demo bearer token to whatever network
the computer is on. A browser on this computer can use the Tailscale address
too.

In development, the API accepts cross-origin requests from `localhost`,
`127.0.0.1`, Tailscale addresses (100.64.0.0/10), MagicDNS names on your
tailnet, such as `https://laptop.tail1234.ts.net`, and this computer's short
MagicDNS name, such as `http://laptop:8081`. The short name is the computer's
host name, so it won't match if the machine has been renamed in the Tailscale
admin console. See `config/initializers/cors.rb`.

Rails asks the running Tailscale for your tailnet's MagicDNS domain when it
starts. Set `TAILNET_DOMAIN`, for example to `tail1234.ts.net`, to choose it
yourself. Other tailnets' `.ts.net` names are refused, because anyone can put a
page on one with Tailscale Funnel. If Rails can't find the domain, it prints a
warning, and full MagicDNS names stop working until you start Tailscale and
restart Rails. Tailscale addresses still work.
