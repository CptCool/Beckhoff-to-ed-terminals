FROM nginx:stable-alpine

COPY nginx/default.conf  /etc/nginx/conf.d/default.conf
COPY nginx/snippets/     /etc/nginx/snippets/
COPY public/             /usr/share/nginx/html/

RUN nginx -t

EXPOSE 80
# Traefik ignores containers until they are healthy, so probe quickly during start-up.
HEALTHCHECK --interval=30s --timeout=3s --retries=3 --start-period=20s --start-interval=1s \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1
