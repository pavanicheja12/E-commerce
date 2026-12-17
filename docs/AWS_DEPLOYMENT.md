# AWS Production Deployment Guide

This guide outlines how to deploy **ApexCommerce** cleanly to AWS using managed PostgreSQL, Redis, container orchestration, and encrypted secret management.

## 1. Target AWS Topology

- **Compute**: Amazon ECS on AWS Fargate (private subnets) for the Spring Boot backend (`backend/Dockerfile`) and S3 + CloudFront (or ECS Nginx task via `Dockerfile.frontend`) for the React Admin Dashboard.
- **Ingress & TLS**: Application Load Balancer (ALB) in public subnets with AWS Certificate Manager (ACM) HTTPS termination (`443 -> 8080`).
- **Database**: Amazon RDS for PostgreSQL 16 (Multi-AZ in private DB subnets, automated snapshots, security group allowing port `5432` strictly from the ECS task security group).
- **Cache & Token Revocation**: Amazon ElastiCache for Redis 7 (private subnets, transit encryption enabled, security group allowing port `6379` strictly from ECS tasks).
- **Secrets**: AWS Secrets Manager storing `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` (random >= 32 bytes), `PAYMENT_KEY_ID`, `PAYMENT_KEY_SECRET`, `PAYMENT_WEBHOOK_SECRET`, and `ADMIN_BOOTSTRAP_TOKEN`.

## 2. Build & Push Container Images to Amazon ECR

```bash
aws ecr create-repository --repository-name apex-commerce-backend --region us-east-1
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com

docker build -t apex-commerce-backend ./backend
docker tag apex-commerce-backend:latest <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/apex-commerce-backend:latest
docker push <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/apex-commerce-backend:latest
```

## 3. ECS Task Definition & Environment Variables

Inject secrets via ECS `secrets` (from AWS Secrets Manager) rather than plain `environment` variables:

| Variable | Source | Notes |
|---|---|---|
| `DB_URL` | Task env | `jdbc:postgresql://<rds-endpoint>:5432/ecommerce?sslmode=require` |
| `DB_USERNAME` / `DB_PASSWORD` | Secrets Manager | RDS credentials |
| `REDIS_HOST` / `REDIS_PORT` | Task env | ElastiCache primary endpoint |
| `JWT_SECRET` | Secrets Manager | Minimum 32-byte random string |
| `PAYMENT_KEY_SECRET` / `PAYMENT_WEBHOOK_SECRET` | Secrets Manager | Razorpay / Stripe sandbox or live secrets |
| `CORS_ALLOWED_ORIGINS` | Task env | Exact HTTPS origin of the admin dashboard (e.g., `https://admin.yourdomain.com`) |

## 4. Health Checks & Rolling Deployments

- Configure the ALB Target Group health check path to `/actuator/health` (HTTP `200`).
- Flyway runs schema migrations automatically at startup (`baseline-on-migrate: false`); for multi-task rolling updates, run Flyway as a pre-deploy ECS one-off task when applying breaking DDL changes.
- Enable CloudWatch Container Insights and RDS Enhanced Monitoring before opening traffic.

## 5. Pre-Production Security Checklist

- Rotate `ADMIN_BOOTSTRAP_TOKEN` and unset it after provisioning the initial admin user.
- Restrict RDS and ElastiCache security groups to the ECS backend security group only.
- Enforce HTTPS-only listeners on the ALB (`HTTP:80 -> HTTPS:443` redirect).
- Store webhook secrets securely and verify `X-Webhook-Signature` on every `/api/payments/webhook` request.
