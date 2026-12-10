# Database — Asakai Media

## Provisioning status

- Database: asakai_media
- Application role: asakai_media_app
- Engine: PostgreSQL 17.12
- Existing container: homeserver-postgres
- Docker network: homeserver-db
- Connection alias: postgres:5432
- Migration: 20261210120000_init — applied successfully
- Prisma ORM: 7.10.1
- Application pool target: 5 connections

The database and role were created without changing the PostgreSQL container, global configuration, or other databases. The application role is not a superuser and cannot create databases or roles.

## Initial data

- 5 categories
- 10 category translations (Indonesian and English)
- 0 admin users
- 0 posts
- 0 post translations
- 0 media assets
- 0 audit log entries

The category seed is idempotent. No Super Admin account or article content has been inserted.

## Credentials

The generated DATABASE_URL is stored in /etc/asakai-media/asakai.env with root:root ownership and mode 0600. Never copy its contents into chat, Git, logs, or project documentation.

## Migrations

Use Prisma migrations only. Production deployment uses prisma migrate deploy. Do not use prisma migrate reset or manually alter production tables.
