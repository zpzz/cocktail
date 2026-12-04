#!/bin/sh
set -eu

: "${H5_API_UPSTREAM:=java-service:8080}"
: "${H5_MEDIA_UPSTREAM:=ai-service:8000}"

envsubst '${H5_API_UPSTREAM} ${H5_MEDIA_UPSTREAM}' \
  < /etc/nginx/templates/default.conf.template \
  > /etc/nginx/conf.d/default.conf

exec nginx -g 'daemon off;'
