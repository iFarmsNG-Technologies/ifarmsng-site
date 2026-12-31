# Putting the site online

One server runs everything with Docker: the website and its API, the PostgreSQL database, and Caddy, which gets and
renews the https certificate by itself.

## What you need
- **A domain name.**
- **A VPS** (a small rented server) with Ubuntu and at least 2 GB of memory. Building the site needs that much.
- **An email account** for sending inquiries to the team. This can be added later.

## First time
1. **Point the domain at the server.** Where you bought the domain, add two DNS records of type `A`, one for `@` and
   one for `www`, both with the server's IP address. This can take a few hours to work.
2. **Open the server's ports 80 and 443** if your host has a firewall page.
3. **Log in to the server** with `ssh root@SERVER_IP` and install Docker:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
4. **Download the project.** GitHub asks for a login if the repository is private; use a
   [personal access token](https://github.com/settings/tokens) as the password.
   ```bash
   git clone https://github.com/iFarmsNG-Technologies/ifarmsng-site.git
   cd ifarmsng-site
   ```
5. **Create the settings** and fill in `DOMAIN`, `POSTGRES_PASSWORD` and, if you have it, the email account. Remove the
   `#` in front of the first two. `DATABASE_URL` and `TRUST_PROXY` are ignored here.
   ```bash
   cp .env.example .env
   nano .env
   ```
6. **Start it.** The first time takes several minutes.
   ```bash
   docker compose up --build --detach
   ```
7. Open `https://` followed by your domain, send a test inquiry, and check that the email arrives.

## Protect the server
Do this right after the first start:
- **Log in with an SSH key instead of a password.** Most hosts let you add one when you order the server. Password
  logins are attacked constantly.
- **Install security updates automatically:** `apt install unattended-upgrades`
- **Turn on two-step login** for your accounts at the host, the domain seller, the email provider and GitHub.

## Updating to the latest version
```bash
git pull
docker compose up --build --detach
```
Run the second command after changing `.env` too.

## Looking after it
See the latest inquiries:
```bash
docker compose exec db psql -U ifarmsng -c "SELECT created_at, full_name, email, subject, notified_at FROM inquiries ORDER BY created_at DESC LIMIT 20"
```
An empty `notified_at` means the email has not been sent yet. To see why, look at the log:
```bash
docker compose logs --tail 50 app
```
Back up the database, and copy the file to another computer regularly:
```bash
docker compose exec -T db pg_dump -U ifarmsng ifarmsng > backup-$(date +%F).sql
```
**Never run `docker compose down --volumes`**: it deletes the database.
