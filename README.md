# Beacon Workforce Platform

A workforce directory platform evolved from the original Employee Directory API. The repository keeps its existing Node.js/Express and MySQL foundation while adding a complete web experience, containerized local development, Kubernetes deployment with Helm, Terraform-managed AWS infrastructure, and a single CI/CD workflow.

> **Status:** development foundation. Local application workflows are intended to be runnable. AWS infrastructure is optional and incurs costs; it is not deployed automatically.

## Product experience

Beacon is a people operations workspace, not a generic admin template. The web app includes:
- Responsive people directory with search and department filtering
- Create, edit, and delete employee flows
- Workspace overview and operational connection state
- CSV export
- Empty, loading, error, and success states

The frontend is in `web/` (React + TypeScript + Vite). It calls the existing API through `/api`, proxied by Nginx to the API service.

## Architecture

```text
Browser
  |
  v
Nginx / React web (web/)
  |  /api/*
  v
Node.js + Express API (app/)
  |                 \
  v                  v
MySQL             Prometheus metrics
                     |
                     v
                  Grafana

Delivery:
GitHub Actions -> container images -> Amazon ECR -> Amazon EKS
                                      ^
                                      |
                               Terraform foundation
Kubernetes application packaging -> Helm chart
```

### Technology decisions

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React, TypeScript, Vite | People operations experience |
| Backend | Node.js 22, Express 5 | REST API and business logic |
| Database | MySQL 8.4 | Employee persistence |
| Containers | OCI images, Dockerfiles | Reproducible application packaging |
| Orchestration | Kubernetes | Scheduling, health checks, service discovery, scaling |
| Packaging | Helm | Reusable Kubernetes release configuration |
| Infrastructure | Terraform | AWS VPC, EKS, ECR |
| CI/CD | GitHub Actions + AWS OIDC | Test, build, publish, deploy |
| Observability | Prometheus + Grafana | Metrics collection and visualization |

**Why Node.js stays:** the repository already has a working Express API and tests. Rewriting it in Go or Rust just to add another language would add migration risk without improving the current product. Go is a good next step when a real asynchronous worker or high-throughput service is required. Rust is not needed for this workload yet.

**Kubernetes does not remove the need for container images.** Dockerfiles remain the build recipe; Kubernetes runs the resulting OCI images (typically through containerd on worker nodes). Docker Compose remains a convenient local integration environment, not the production orchestrator.

## Repository map

```text
.
├── app/                         # Existing Node.js REST API
│   ├── models/                  # MySQL persistence
│   ├── routes/                  # Employee endpoints
│   ├── tests/                   # API tests
│   └── Dockerfile
├── web/                         # New React + TypeScript frontend
│   ├── src/
│   ├── nginx.conf
│   └── Dockerfile
├── deploy/
│   ├── kubernetes/              # Local cluster helper files
│   └── helm/beacon-platform/    # API + web Helm chart
├── infra/terraform/             # AWS VPC, EKS and ECR
├── .github/workflows/           # Single CI/CD pipeline
├── prometheus/
├── grafana/
└── docker-compose.yml
```

## Run locally

Requirements:
- Node.js 22+
- npm
- Docker Desktop with Compose v2

1. Create local environment file:

   ```bash
   cp .env.example .env
   ```

   Replace the local-only passwords in `.env`.

2. Start the full stack:

   ```bash
   docker compose up --build
   ```

3. Open:
   - Web app: http://localhost:8080
   - API health: http://localhost:3000/health
   - API readiness: http://localhost:3000/readyz
   - API docs contract: `openapi.yaml`
   - Prometheus: http://localhost:9090
   - Grafana: http://localhost:3001

   Grafana's local default is `admin` / `change-me-local` unless overridden in `.env`. Change it before sharing the environment.

4. Stop the stack:

   ```bash
   docker compose down
   ```

   To also delete the local database and Grafana data:

   ```bash
   docker compose down -v
   ```

### Run API and frontend outside containers

API:
```bash
cd app
npm ci
# Configure DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME.
npm test
npm start
```

Frontend:
```bash
cd web
npm install
npm run dev
```

For Vite development, set `VITE_API_BASE_URL` to the API origin plus route prefix (for example `http://localhost:3000`). The production Nginx container proxies `/api/*` to the API service.

## API surface

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Liveness |
| GET | `/readyz` | Database readiness |
| GET | `/metrics` | Prometheus metrics |
| GET | `/employees` | List employees |
| POST | `/employees` | Create employee |
| GET | `/employees/:id` | Get one employee |
| PUT | `/employees/:id` | Update employee |
| DELETE | `/employees/:id` | Delete employee |

The API retains the singular `/employee` route alias for compatibility with the original repository.

## Kubernetes locally (kind)

Kubernetes is the deployment target. Docker Compose is only the quick local integration setup.

1. Install `kind`, `kubectl`, and Helm.
2. Create a local cluster:

   ```bash
   kind create cluster --config deploy/kubernetes/kind-config.yaml
   ```

3. Build images and load them into kind:

   ```bash
   docker build -t beacon-api:dev ./app
   docker build -t beacon-web:dev ./web
   kind load docker-image beacon-api:dev beacon-web:dev --name beacon-local
   ```

4. Create the namespace and database secret. Use a reachable MySQL endpoint; the commands below are examples, not production credentials:

   ```bash
   kubectl create namespace beacon
   kubectl -n beacon create secret generic beacon-api-secrets \
     --from-literal=DB_HOST=<mysql-host> \
     --from-literal=DB_PORT=3306 \
     --from-literal=DB_USER=<db-user> \
     --from-literal=DB_PASSWORD='<db-password>' \
     --from-literal=DB_NAME=<database>
   ```

5. Install the chart:

   ```bash
   helm upgrade --install beacon-platform deploy/helm/beacon-platform \
     --namespace beacon \
     --set api.image.repository=beacon-api --set api.image.tag=dev \
     --set web.image.repository=beacon-web --set web.image.tag=dev
   ```

6. Forward the web service:

   ```bash
   kubectl -n beacon port-forward svc/beacon-web 8080:8080
   ```

   Open http://localhost:8080.

7. Inspect resources:

   ```bash
   kubectl -n beacon get deploy,pods,svc,hpa
   kubectl -n beacon logs deploy/beacon-api
   ```

The API pod uses a Kubernetes Secret for database configuration. Do not put real passwords in Helm values or commit Secret manifests.

## AWS infrastructure with Terraform

`infra/terraform` provisions:
- VPC with public and private subnets across two Availability Zones
- Single NAT Gateway for the development baseline
- EKS control plane and a managed worker node group
- Two ECR repositories (API and web), with scan-on-push and immutable tags

### Cost and security warning

**EKS, worker nodes, NAT Gateway, load balancers, ECR storage, and data transfer can incur charges.** This is not a Free Tier deployment. Even an idle EKS cluster and NAT Gateway can cost money. Review AWS Pricing Calculator and your account's Service Control Policies before applying.

The EKS public endpoint is restricted by default to `127.0.0.1/32`, which is intentionally unusable from your workstation. Set `cluster_endpoint_public_access_cidrs` in `terraform.tfvars` to your current public IP with `/32` before applying. Never use `0.0.0.0/0`. The default node group is one `t3.medium` instance. Destroy the environment when finished.

1. Install Terraform 1.6+ and configure AWS credentials with least privilege.
2. From `infra/terraform`:

   ```bash
   cp terraform.tfvars.example terraform.tfvars
   terraform init
   terraform fmt -check
   terraform validate
   terraform plan
   ```

3. Review the complete plan and estimated cost. Only then:

   ```bash
   terraform apply
   ```

4. Configure kubectl:

   ```bash
   aws eks update-kubeconfig --region ap-southeast-2 --name beacon-dev-eks
   kubectl get nodes
   ```

5. Tear down when finished:

   ```bash
   terraform destroy
   ```

Terraform state contains infrastructure metadata. Use a secured remote S3 backend with state locking before team/production use; the starter intentionally does not create a remote state bucket automatically.

## GitHub Actions CI/CD

The workflow in `.github/workflows/pipeline.yml`:
1. Runs API tests.
2. Builds the React frontend.
3. Lints the Helm chart.
4. On pushes to `main`, authenticates to AWS using GitHub OIDC, builds/pushes both images to ECR, and deploys the Helm release to EKS.

Configure repository/environment settings:
- Secret `AWS_ROLE_ARN`: IAM role trusted for this GitHub repository and branch/environment.
- Variable `AWS_REGION`: e.g. `ap-southeast-2`.
- Variable `EKS_CLUSTER_NAME`: e.g. `beacon-dev-eks`.
- Optional variables `ECR_API_REPOSITORY` and `ECR_WEB_REPOSITORY` if repository names differ.

The AWS role needs narrowly scoped ECR push permissions and EKS access. Grant the GitHub role Kubernetes access through the EKS access entry mechanism. Do not use long-lived AWS access keys.

The pipeline deploy job assumes the cluster and database Secret already exist. Configure the Kubernetes Secret before the first deployment.

## Before production

This repository is a professional development baseline, not a claim of production readiness. Complete these items before exposing it publicly:
- Add authentication and authorization (OIDC/Cognito or another identity provider).
- Add request validation and API rate limiting.
- Add database migrations instead of creating tables at application startup.
- Move database credentials to AWS Secrets Manager or External Secrets.
- Configure TLS, DNS, ingress controller, and WAF.
- Restrict EKS API access and define network policies.
- Add backups, restore tests, SLOs, alert routing, and log aggregation.
- Add integration tests against a disposable MySQL instance.
- Configure remote Terraform state and policy checks.
- Review image vulnerabilities and dependency update automation.

## License

Add the license that matches the intended distribution of this project.
