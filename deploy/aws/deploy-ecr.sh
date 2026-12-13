#!/usr/bin/env bash
set -euo pipefail

# Build and push Moodverse Docker image to Amazon ECR, then deploy/update AWS App Runner.
# Prerequisites: aws CLI v2 (authenticated), docker, and env vars set or passed via AWS Secrets Manager.

AWS_REGION="${AWS_REGION:-us-east-1}"
ECR_REPO="${ECR_REPO:-moodverse}"
SERVICE_NAME="${SERVICE_NAME:-moodverse-prod}"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)}"

command -v aws >/dev/null 2>&1 || { echo "Error: aws CLI is required."; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "Error: docker is required."; exit 1; }

ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
ECR_URI="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${ECR_REPO}"
FULL_IMAGE="${ECR_URI}:${IMAGE_TAG}"

echo "▶ Ensuring ECR repository ${ECR_REPO} exists in ${AWS_REGION}..."
aws ecr describe-repositories --repository-names "${ECR_REPO}" --region "${AWS_REGION}" >/dev/null 2>&1 \
  || aws ecr create-repository \
       --repository-name "${ECR_REPO}" \
       --image-scanning-configuration scanOnPush=true \
       --region "${AWS_REGION}" >/dev/null

echo "▶ Logging into Amazon ECR..."
aws ecr get-login-password --region "${AWS_REGION}" \
  | docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

echo "▶ Building linux/amd64 production container (${FULL_IMAGE})..."
docker build --platform linux/amd64 -t "${FULL_IMAGE}" .

echo "▶ Pushing image to ECR..."
docker push "${FULL_IMAGE}"

echo "▶ Image pushed: ${FULL_IMAGE}"
echo ""
echo "Next: create or update the App Runner service in AWS Console or CLI:"
echo "  - Port: 3000"
echo "  - Health check path: /api/health"
echo "  - Required runtime env/secrets: GEMINI_API_KEY, MONGODB_URI, MONGODB_DB_NAME, APP_URL, ALLOWED_ORIGINS, ADMIN_EMAILS, STRICT_X_FRAME_OPTIONS=true"
