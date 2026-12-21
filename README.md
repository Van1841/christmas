# unwrap me \u2014 gift booth

A camera web app: the screen starts wrapped like a Christmas / New Year gift. Untie the bow, tear the paper, pop the bubble wrap (finger, hand, touch, or pout & blow), then dress up in stickers and shoot a 4-pic photobooth strip. Every photo lands in an admin gallery.

## run
```
node server.js        # no dependencies, Node 18+
```
open http://localhost:3000 (camera needs `localhost` or https; for a phone use e.g. `cloudflared tunnel --url http://localhost:3000`).

## admin
`/admin` — asks for the admin password (default `pooping`, set your own with the `ADMIN_KEY` env var). See everyone who tried it, photos live as they are shot, and match poses for the "with van" strips (camera or upload). The password is sent in a header, never in the URL.
