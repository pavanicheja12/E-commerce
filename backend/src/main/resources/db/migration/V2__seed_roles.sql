-- V2__seed_roles.sql
-- Seed canonical RBAC roles idempotently

INSERT INTO roles (name)
VALUES ('ROLE_CUSTOMER'), ('ROLE_ADMIN')
ON CONFLICT (name) DO NOTHING;
