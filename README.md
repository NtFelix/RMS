# Mietevo - Property Management System

Mietevo is a comprehensive property management SaaS application tailored for the German market. It provides tools for managing tenants (Mieter), apartments (Wohnungen), houses (Häuser), finances (Finanzen), and operating costs (Betriebskosten).

## Tech Stack

The application is built with a modern stack emphasizing performance, type safety, and developer experience:

-   **Framework:** [Next.js 16 (App Router)](https://nextjs.org/)
-   **Language:** [TypeScript](https://www.typescriptlang.org/) (Strict mode)
-   **Frontend:** [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/), [Shadcn/ui](https://ui.shadcn.com/) (Radix UI)
-   **Backend / Database:** [Supabase](https://supabase.com/) (PostgreSQL, Auth, Realtime, Storage — schema & migrations maintained in the `mietevo-db` repository) and a [Cloudflare Workers](https://workers.cloudflare.com/) backend service (`workers/mietevo-backend`, `backend.mietevo.de`)
-   **State Management:** [Zustand](https://github.com/pmndrs/zustand)
-   **Validation:** [Zod](https://zod.dev/)
-   **Payments:** [Stripe](https://stripe.com/)
-   **Analytics & Observability:** [PostHog](https://posthog.com/) and [OpenTelemetry](https://opentelemetry.io/) (traces, metrics, logs)
-   **Testing:** [Jest](https://jestjs.io/), [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/), [Playwright](https://playwright.dev/), [Vitest](https://vitest.dev/) (`workers/mietevo-backend`)

## Prerequisites

-   Node.js (v26, see `engines.node` in `package.json` and `Dockerfile`)
-   npm

## Installation

1.  Clone the repository:
    ```bash
    git clone <repository-url>
    cd mietevo
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

## Environment Variables

Create a `.env.local` file in the root directory. See `.env.example` for the full list of supported variables (including Supabase, Stripe, PostHog, Resend, worker URL, and optional `USER_HEADER_SECRET`).

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Stripe
STRIPE_SECRET_KEY=your_stripe_secret_key
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=your_stripe_publishable_key

# PostHog (Analytics, Logs & Tracing)
NEXT_PUBLIC_POSTHOG_KEY=phc_your_public_project_key
NEXT_PUBLIC_POSTHOG_HOST=/assets/v2
NEXT_PUBLIC_POSTHOG_UI_HOST=https://eu.posthog.com
POSTHOG_API_KEY=phc_your_server_project_key
POSTHOG_HOST=https://eu.i.posthog.com
POSTHOG_PERSONAL_API_KEY=phx_your_personal_api_key
# Optional: force the route-handler proxy (app/assets/v2/[...path]) instead of Next.js rewrites
# POSTHOG_PROXY_MODE=route
```

## Running the Application

Start the development server:

```bash
npm run dev
```

The application will be available at `http://localhost:3000`.

## Scripts

-   `npm run dev`: Starts the Next.js development server.
-   `npm run build`: Generates `llms.txt` (`scripts/generate-llms-txt.mjs`) and builds the application for production.
-   `npm start`: Starts the production server.
-   `npm run lint`: Runs ESLint to check for code quality issues.
-   `npm test`: Runs the Jest test suite.
-   `npm run test:e2e`: Runs the Playwright end-to-end test suite.

## Project Structure

-   **`app/`**: Next.js App Router directory. Contains pages, layouts, and API routes.
    -   `app/(dashboard)`: Protected dashboard routes.
    -   `app/[entity]-actions.ts`: Server Actions for business logic (e.g., `mieter-actions.ts`).
-   **`components/`**: Reusable React components.
    -   `components/ui/`: Shadcn/ui primitives.
-   **`lib/`**: Backend utilities and service configurations (Supabase, Stripe, PostHog/OpenTelemetry).
-   **`utils/`**: General utility functions (calculations, formatting).
-   **`types/`**: TypeScript type definitions.
    -   `types/supabase.ts`: Generated database types.
-   **`proxy.ts`**: Next.js request proxy for session refresh, route permission checks, CSP, and security headers.
-   **`workers/mietevo-backend/`**: Cloudflare Workers backend service (`backend.mietevo.de`), tested with Vitest.
-   **`supabase/`**: Legacy SQL/migration scripts (active database schema and migrations live in the `mietevo-db` repository).
-   **`public/`**: Static assets.

## Architecture & Conventions

### Server vs. Client Components
The application leverages Next.js Server Components for data fetching and initial rendering. Client Components (`'use client'`) are used for interactive elements.

### Server Actions
Data mutations (Create, Update, Delete) are handled via Server Actions located in `app/[entity]-actions.ts` files. These actions handle validation, database interaction, and revalidation.

### Database & Domain Language
While the code and documentation are in English, the database schema and business logic concepts use **German** terminology to match the domain:
-   `Mieter` (Tenant)
-   `Wohnung` (Apartment)
-   `Haus` (House)
-   `Betriebskosten` (Operating Costs)

### Deployment
- **Web App (Google Cloud Run):** Containerized with **Docker** (`node:26.14.0-alpine`, Next.js `standalone` output) and deployed to **Google Cloud Run**. GitHub Actions builds the image, pushes it to **Artifact Registry**, deploys preview environments for pull requests, and deploys `main` to production upon passing CI checks.
- **Backend Worker (Cloudflare Workers):** `workers/mietevo-backend` is deployed to **Cloudflare Workers** (`backend.mietevo.de`) via `.github/workflows/backend-ci.yml`.

### Docker Support
You can build and run the application locally using Docker:

```bash
# Build the image
docker build -t mietevo .

# Run the container
docker run -p 3000:3000 --env-file .env.local mietevo
```

## Testing

The project maintains a comprehensive test suite.

-   **Unit & Integration Tests (Next.js app)**: Run via Jest.
    ```bash
    npm test
    ```
-   **Backend Worker Tests**: Run via Vitest inside `workers/mietevo-backend`.
    ```bash
    cd workers/mietevo-backend && npm test
    ```
-   **End-to-End Tests**: Run via Playwright (`npm run test:e2e`; see `AGENTS.md` for smoke, full, and instant-navigation commands).

## License

Private
