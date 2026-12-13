# Deploying Moodverse on AWS

Moodverse is a full-stack Node.js 24 + Express + WebSocket (`/api/live-voice`) + Vite SPA/SSR-SEO application. Because it serves both HTTP APIs and live WebSocket voice streams, deploy it as a long-running Node/Docker service on AWS (**App Runner**, **ECS Fargate + ALB**, or **EC2 + Docker**).

> **Important Pre-Deploy Step — Rotate Credentials:**
> Rotate any API keys or database passwords that were previously stored in `.env.example` before pushing to production, and store live credentials only in AWS Secrets Manager / App Runner Environment Secrets (never in Git).

---

## Option 1: AWS App Runner (Fastest Managed Deployment)

App Runner provides automatic HTTPS, auto-scaling, health checks (`/api/health`), and WebSocket support with minimal setup.

### A. Container Deploy via Amazon ECR (Recommended — uses Node 24)
1. Install AWS CLI v2 and Docker, then configure credentials (`aws configure`).
2. Build and push the production container image:
   ```bash
   chmod +x deploy/aws/deploy-ecr.sh
   AWS_REGION=us-east-1 ECR_REPO=moodverse ./deploy/aws/deploy-ecr.sh
   ```
3. In **AWS App Runner Console -> Create service**:
   - **Source**: Container registry -> Amazon ECR -> select the pushed `moodverse:<tag>` image.
   - **Port**: `3000`
   - **Health check**: HTTP `/api/health`
   - **Environment variables / Secrets**:
     - `NODE_ENV=production`
     - `PORT=3000`
     - `STRICT_X_FRAME_OPTIONS=true`
     - `GEMINI_API_KEY` (from Secrets Manager)
     - `MONGODB_URI` (from Secrets Manager, optional; falls back to Firestore if unset)
     - `MONGODB_DB_NAME=moodverse`
     - `APP_URL=https://<your-apprunner-or-custom-domain>`
     - `ALLOWED_ORIGINS=https://<your-apprunner-or-custom-domain>`
     - `ADMIN_EMAILS=<your-admin-email>`
     - `WS_TICKET_SECRET=<random-64-char-hex-secret>`

### B. Source Deploy from GitHub
Use the included [apprunner.yaml](./apprunner.yaml) directly when connecting a GitHub repository in App Runner, then add the secrets above in the App Runner Console.

---

## Option 2: AWS ECS Fargate + Application Load Balancer

Use [deploy/aws/ecs-fargate-alb.yml](./deploy/aws/ecs-fargate-alb.yml) after pushing your image to ECR with `deploy/aws/deploy-ecr.sh`:

```bash
aws cloudformation deploy \
  --template-file deploy/aws/ecs-fargate-alb.yml \
  --stack-name moodverse-prod \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    ImageUri="<ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/moodverse:<TAG>" \
    VpcId="<VPC_ID>" \
    SubnetIds="<SUBNET_1>,<SUBNET_2>" \
    GeminiApiKeySecretArn="<SECRETS_MANAGER_ARN>" \
    MongoUriSecretArn="<MONGO_SECRETS_MANAGER_ARN>" \
    AppUrl="https://moodverse.example.com" \
    AdminEmails="admin@example.com"
```

Attach an **ACM TLS certificate** on port `443` of the ALB (and redirect HTTP 80 -> HTTPS 443) before going live, because WebSockets (`wss://`), camera/microphone permissions, and PWA service workers require HTTPS in production browsers.

---

## Option 3: AWS EC2 (Docker + Caddy/Nginx HTTPS)

On an Ubuntu/Amazon Linux EC2 instance with Docker installed and ports `80`/`443` open in its Security Group:

```bash
# On the EC2 instance:
docker build -t moodverse:latest .
docker run -d \
  --name moodverse \
  --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  --env-file .env.production \
  moodverse:latest
```

Put **Caddy** or **Nginx + Certbot** in front of `127.0.0.1:3000` with WebSocket upgrade headers (`Upgrade` / `Connection`) for `/api/live-voice`.

---

## Post-Deploy Checklist (Firebase + MongoDB Atlas + Smoke Checks)

1. **Firebase Console (`moodverse-960cd`) -> Authentication**:
   - Click **Get started** under **Authentication** (if not yet initialized — required to clear `CONFIGURATION_NOT_FOUND`).
   - Under **Sign-in method**, enable **Email/Password** and **Google**.
   - Under **Settings -> Authorized domains**, ensure `localhost` (for local dev) AND your AWS domain (e.g., `your-app.awsapprunner.com`, ALB DNS, or custom domain) are listed.
2. **Firebase Console (`moodverse-960cd`) -> Firestore Database**:
   - Create the `(default)` Firestore database and publish `firestore.rules` (via Firebase Console -> Rules or `firebase deploy --only firestore:rules`).
3. **MongoDB Atlas -> Security -> Network Access**:
   Allow your AWS NAT Gateway IPs (or App Runner egress / `0.0.0.0/0` with strong credentials).
4. **Verify live deployment**:
   ```bash
   curl -i https://<YOUR_AWS_DOMAIN>/api/health
   curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<YOUR_AWS_DOMAIN>/api/aura/chat  # expect 401
   curl -s https://<YOUR_AWS_DOMAIN>/?module=voice | grep -E "rel=\"canonical\"|moodverse-dynamic-ld"
   ```
