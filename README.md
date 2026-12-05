# Riuso — marketplace dell'usato (PWA demo)

PWA in stile Vinted per comprare e vendere oggetti di seconda mano. È una **demo**: i pagamenti
sono simulati e non avvengono addebiti reali.

Interfaccia in italiano, tema chiaro/scuro, layout responsive con bottom navigation su mobile.

## Stack

| Livello | Tecnologia |
| --- | --- |
| Frontend | React 19 + TypeScript + Vite 7, React Router 7, CSS custom properties |
| PWA | manifest + service worker propri (`public/manifest.webmanifest`, `public/sw.js`) |
| Backend | Neon Functions (Node.js) con Hono |
| Database | Neon Postgres (`pg` pool, transazioni) |
| Autenticazione | Neon Auth (Managed Better Auth) con JWT verificati via JWKS |
| Foto | Neon Object Storage (S3-compatibile) con upload presigned |

## Architettura

```mermaid
flowchart LR
  subgraph Browser
    PWA["React PWA<br/>Vite proxy in dev, VITE_API_URL in produzione"]
  end
  subgraph Neon["Neon (branch production)"]
    FN["Function api<br/>(Hono)"]
    PG[("Postgres<br/>neondb")]
    AUTH["Neon Auth<br/>Better Auth + JWT"]
    S3[("Object Storage<br/>bucket item-photos")]
  end
  PWA -- "fetch /api/*" --> FN
  PWA -- "sign-up / sign-in / token" --> AUTH
  PWA -- "PUT presigned" --> S3
  FN -- "pg pool" --> PG
  FN -- "verifica JWT (JWKS)" --> AUTH
  FN -- "presign + URL pubblici" --> S3
```

Il frontend non conosce l'URL della Function: in sviluppo e in preview Vite inoltra `/api/*` al
dominio della Function, calcolato da `NEON_BRANCH_ID` + `NEON_FUNCTION_HOST_SUFFIX`. L'URL di
Neon Auth viene iniettato a build time tramite `__NEON_AUTH_URL__` (da `NEON_AUTH_BASE_URL`).

## Demo online

**https://davideboga-debug.github.io/ProgettoInformatica1/**

Il sito è ospitato su GitHub Pages (build statica, branch `gh-pages`). Le API restano su Neon
Functions e il frontend le chiama direttamente via `VITE_API_URL`; l'origine GitHub Pages è tra i
domini fidati di Neon Auth e tra le origini CORS consentite dalla Function.

Per aggiornare la demo dopo una modifica:

```bash
npm run deploy:pages   # build con base /ProgettoInformatica1/ + push su gh-pages
```

Il routing SPA su GitHub Pages usa `404.html` (copia della shell) e `.nojekyll`, generati
automaticamente dallo script `scripts/pages-build.mjs`.

## Schema ER / logico

```mermaid
erDiagram
  APP_USERS ||--o{ ITEMS : "vende"
  APP_USERS ||--o{ FAVORITES : "salva"
  APP_USERS ||--o{ OFFERS : "propone"
  APP_USERS ||--o{ ORDERS : "compra"
  APP_USERS ||--o{ ORDERS : "vende"
  APP_USERS ||--o{ REVIEWS : "scrive"
  APP_USERS ||--o{ REVIEWS : "riceve"

  CATEGORIES ||--o{ ITEMS : "classifica"
  SIZES ||--o{ ITEMS : "taglia"

  ITEMS ||--o{ ITEM_PHOTOS : "ha"
  ITEMS ||--o{ FAVORITES : "è salvato"
  ITEMS ||--o{ OFFERS : "riceve"
  ITEMS ||--o{ ORDERS : "viene venduto"

  ORDERS ||--|| PAYMENTS : "pagamento demo"
  ORDERS ||--|| SHIPMENTS : "spedizione"
  ORDERS ||--o| REVIEWS : "recensione"

  APP_USERS {
    text id PK "= sub del JWT Neon Auth"
    text email
    text display_name
    text avatar_key
    text bio
    text city
    timestamptz created_at
  }
  CATEGORIES {
    serial id PK
    text slug UK
    text name
    text icon
  }
  SIZES {
    serial id PK
    text label UK
    int sort_order
  }
  ITEMS {
    uuid id PK
    text seller_id FK
    text title
    text description
    int price_cents
    int category_id FK
    int size_id FK
    text condition "nuovo|come_nuovo|ottimo|buono|discreto"
    text status "draft|active|reserved|sold|archived"
    text city
    timestamptz created_at
  }
  ITEM_PHOTOS {
    uuid id PK
    uuid item_id FK
    text storage_key "chiave su Object Storage"
    int sort_order
  }
  FAVORITES {
    text user_id PK,FK
    uuid item_id PK,FK
    timestamptz created_at
  }
  OFFERS {
    uuid id PK
    uuid item_id FK
    text buyer_id FK
    int amount_cents
    text message
    text status "pending|accepted|declined|expired|withdrawn"
    timestamptz created_at
    timestamptz responded_at
  }
  ORDERS {
    uuid id PK
    uuid item_id FK
    text buyer_id FK
    text seller_id FK
    int amount_cents
    text status "pending|paid|shipped|delivered|cancelled"
    text shipping_name
    text shipping_address
    text shipping_city
    text shipping_postal_code
    timestamptz created_at
  }
  PAYMENTS {
    uuid id PK
    uuid order_id FK,UK
    text provider "demo"
    text status "pending|paid|refunded|failed"
    int amount_cents
    timestamptz paid_at
  }
  SHIPMENTS {
    uuid id PK
    uuid order_id FK,UK
    text carrier
    text tracking_number
    text status "preparing|shipped|in_transit|delivered"
    timestamptz shipped_at
    timestamptz delivered_at
  }
  REVIEWS {
    uuid id PK
    uuid order_id FK,UK
    text author_id FK
    text subject_id FK
    smallint rating "1..5"
    text comment
    timestamptz created_at
  }
```

Note di progetto:

- `app_users.id` è il `sub` del JWT emesso da Neon Auth: non esiste una seconda tabella utenti.
- Il profilo applicativo viene creato al primo accesso autenticato (`ensureUser`).
- `payments` e `shipments` sono 1:1 con l'ordine; un ordine nasce già `paid` (pagamento demo).
- Le foto non sono nel database: `item_photos.storage_key` punta all'oggetto; l'URL pubblico è
  costruito lato server dal bucket `item-photos` (policy `public_read`).
- Prima dell'upload le immagini vengono normalizzate nel browser (`src/lib/images.ts`): le foto
  HEIC/HEIF da iPhone sono convertite in JPEG con un decoder WASM caricato solo quando serve, le
  immagini enormi vengono ridimensionate a 1600 px e l'orientamento EXIF viene applicato.
- Indici su feed (`status, created_at`), categoria, venditore, offerte, ordini e recensioni.

## Configurazione Neon

```bash
npx -y neon@latest login
npx -y neon@latest init -y \
  --org-id org-quiet-recipe-08470096 \
  --project-id cold-hall-97074949 \
  --branch production \
  --services postgres,auth,object-storage,functions
npx -y neon@latest deploy -y
```

`neon.ts` dichiara i servizi usati:

```ts
export default defineConfig({
  auth: true,
  functions: { api: { name: "Riuso API", source: "./api/index.ts" } },
  buckets: { "item-photos": { access: "public_read" } },
  branch: (branch) => (branch.exists ? {} : { ttl: "7d" }),
});
```

`neon deploy` crea/aggiorna la Function `api` e il bucket `item-photos`, quindi scarica le
variabili in `.env.local`:

| Variabile | Uso |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Postgres (pooled / diretto per migrazioni) |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` | Neon Auth e verifica JWT |
| `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX` | URL della Function per il proxy Vite |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Object Storage |

Per l'accesso da browser in locale i domini `http://localhost:5173` e `http://localhost:4173`
sono stati aggiunti come trusted domains di Neon Auth:

```bash
npx -y neon@latest neon-auth domain add http://localhost:5173
npx -y neon@latest neon-auth domain add http://localhost:4173
```

## Avvio

```bash
npm install
npm run db:migrate     # applica db/migrations/*.sql (idempotente)
npm run db:seed        # categorie, taglie, 12 annunci demo + foto su Object Storage
npm run dev            # http://localhost:5173
```

Build di produzione e anteprima:

```bash
npm run build          # tsc --noEmit + vite build
npm run preview        # http://localhost:4173 (proxy /api e service worker attivi)
```

## Test end-to-end

```bash
npm run test:e2e
```

Lo script `scripts/e2e.ts` esercita i quattro servizi su un branch reale:

1. `GET /health` → Function + Postgres attivi;
2. `GET /me` senza token → `401`;
3. sign-up di due utenti su Neon Auth + ottenimento JWT;
4. creazione del profilo applicativo dal `sub` del JWT;
5. upload presigned su Object Storage + lettura pubblica dell'immagine;
6. creazione annuncio con foto, preferiti, offerta, accettazione;
7. ordine `paid` + pagamento demo + spedizione, `ship`, `deliver`, recensione;
8. annuncio che passa a `sold`.

Output atteso: 16 check `✓` e `=== E2E PASS ===`.

## API

| Metodo | Percorso | Auth | Descrizione |
| --- | --- | --- | --- |
| GET | `/health` | no | stato Function, Postgres, Auth, Storage |
| GET | `/categories`, `/sizes` | no | tassonomie |
| GET | `/items` | opzionale | feed con `category`, `q`, `seller` |
| GET | `/items/:id` | opzionale | dettaglio + foto + recensioni venditore |
| POST | `/items` | sì | pubblica annuncio con `photoKeys` |
| POST | `/items/:id/favorite` | sì | toggle preferito |
| GET | `/me/favorites` | sì | preferiti |
| POST | `/items/:id/offers` | sì | invia offerta |
| GET | `/me/offers` | sì | offerte ricevute/inviate |
| POST | `/offers/:id/accept` | sì | accetta → ordine pagato (demo) |
| POST | `/offers/:id/decline` | sì | rifiuta |
| POST | `/items/:id/buy` | sì | acquisto immediato |
| GET | `/me/orders` | sì | ordini come acquirente/venditore |
| POST | `/orders/:id/ship` | sì | venditore segna spedito |
| POST | `/orders/:id/deliver` | sì | acquirente conferma consegna |
| POST | `/orders/:id/review` | sì | recensione 1–5 |
| GET | `/users/:id` | opzionale | profilo pubblico + annunci + recensioni |
| GET/PATCH | `/me` | sì | profilo e contatori |
| POST | `/uploads/presign` | sì | URL firmato per PUT su Object Storage |

## Struttura

```
api/                 Function Hono (db, auth JWT, storage S3)
db/migrations/       schema SQL versionato
scripts/             migrate, seed, e2e
src/                 PWA React (pagine, componenti, lib)
public/              manifest, service worker, icone
neon.ts              dichiarazione servizi Neon
```

## Limiti della demo

- Nessun pagamento reale: `payments` documenta solo lo stato simulato.
- Il bucket `item-photos` è `public_read` per mostrare le immagini senza firma.
- Nessuna moderazione, chat o notifica push: il focus è il flusso marketplace completo.
