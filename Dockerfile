# Builds the website and the server into one small image.

FROM node:22-slim AS web
WORKDIR /web
COPY frontend/ifarmsng-web/package.json frontend/ifarmsng-web/package-lock.json ./
RUN npm ci
COPY frontend/ifarmsng-web/ ./
# The public address, used in the previews that social media show for links.
ARG SITE_URL=http://localhost:3000
RUN NEXT_PUBLIC_SITE_URL="$SITE_URL" npm run build

FROM rust:1-slim-trixie AS server
WORKDIR /server
COPY backend/ ./
RUN cargo build --release --locked

FROM debian:trixie-slim
# Certificates are needed for encrypted connections to the email provider.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN useradd --system app
COPY --from=web /web/out /app/web
COPY --from=server /server/target/release/ifarmsng-site /app/ifarmsng-site
ENV FRONTEND_DIR=/app/web
USER app
EXPOSE 3000
CMD ["/app/ifarmsng-site"]
