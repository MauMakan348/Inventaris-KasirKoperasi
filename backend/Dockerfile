FROM docker.io/library/composer:2 AS vendor

WORKDIR /var/www/html

COPY backend/composer.json backend/composer.lock ./
RUN composer install \
    --no-interaction \
    --prefer-dist \
    --no-progress \
    --optimize-autoloader \
    --no-scripts

FROM docker.io/library/php:8.5-cli

ARG APP_USER=app
ARG APP_UID=1000

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl libicu-dev libonig-dev libpq-dev libzip-dev unzip \
    && docker-php-ext-install intl mbstring pdo_pgsql zip \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid "${APP_UID}" "${APP_USER}" \
    && useradd --uid "${APP_UID}" --gid "${APP_UID}" --create-home --shell /usr/sbin/nologin "${APP_USER}"

WORKDIR /var/www/html

COPY --from=vendor /var/www/html/vendor ./vendor
COPY backend .
COPY docker/backend/entrypoint.sh ./docker/backend/entrypoint.sh
COPY docker/backend/uploads.ini /usr/local/etc/php/conf.d/99-uploads.ini

RUN sed -i 's/\r$//' /var/www/html/docker/backend/entrypoint.sh \
    && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs storage/app/public bootstrap/cache \
    && chown -R "${APP_USER}:${APP_USER}" storage bootstrap/cache public

USER ${APP_USER}

EXPOSE 8000

ENTRYPOINT ["/var/www/html/docker/backend/entrypoint.sh"]
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000", "--no-reload"]
