# Riuso — Diagramma Entità–Relazioni (ER)

Schema del database Postgres su Neon (branch `production`).
Fonte di verità: [`db/migrations/0001_init.sql`](../db/migrations/0001_init.sql).
Diagramma renderizzato: [`er-diagram.svg`](./er-diagram.svg) · [`er-diagram.png`](./er-diagram.png).

```mermaid
erDiagram
  app_users ||--o{ items : "vende"
  app_users ||--o{ favorites : "salva"
  items ||--o{ favorites : "è salvato da"
  categories |o--o{ items : "classifica"
  sizes |o--o{ items : "taglia"
  items ||--o{ item_photos : "ha"
  items ||--o{ offers : "riceve"
  app_users ||--o{ offers : "fa"
  items ||--o{ orders : "è venduto in"
  app_users ||--o{ orders : "compra"
  app_users ||--o{ orders : "vende"
  orders ||--o| payments : "ha pagamento"
  orders ||--o| shipments : "ha spedizione"
  orders ||--o| reviews : "riceve recensione"
  app_users ||--o{ reviews : "scrive"
  app_users ||--o{ reviews : "riceve"

  app_users {
    text id PK "sub del JWT Neon Auth"
    text email
    text display_name
    text avatar_key "chiave Object Storage"
    text bio
    text city
    timestamptz created_at
    timestamptz updated_at
  }

  categories {
    int id PK
    text slug UK
    text name
    text icon
  }

  sizes {
    int id PK
    text label UK
    int sort_order
  }

  items {
    uuid id PK
    text seller_id FK
    text title
    text description
    int price_cents "CHECK >= 0"
    int category_id FK "nullable, ON DELETE SET NULL"
    int size_id FK "nullable, ON DELETE SET NULL"
    text condition "nuovo | come_nuovo | ottimo | buono | discreto"
    text status "draft | active | reserved | sold | archived"
    text city
    timestamptz created_at
    timestamptz updated_at
  }

  item_photos {
    uuid id PK
    uuid item_id FK
    text storage_key "chiave Object Storage"
    int sort_order
    timestamptz created_at
  }

  favorites {
    text user_id PK, FK
    uuid item_id PK, FK
    timestamptz created_at
  }

  offers {
    uuid id PK
    uuid item_id FK
    text buyer_id FK
    int amount_cents "CHECK > 0"
    text message
    text status "pending | accepted | declined | expired | withdrawn"
    timestamptz created_at
    timestamptz responded_at
  }

  orders {
    uuid id PK
    uuid item_id FK
    text buyer_id FK
    text seller_id FK
    int amount_cents "CHECK > 0"
    text status "pending | paid | shipped | delivered | cancelled"
    text shipping_name
    text shipping_address
    text shipping_city
    text shipping_postal_code
    timestamptz created_at
    timestamptz updated_at
  }

  payments {
    uuid id PK
    uuid order_id FK, UK
    text provider "default demo"
    text status "pending | paid | refunded | failed"
    int amount_cents
    timestamptz paid_at
    timestamptz created_at
  }

  shipments {
    uuid id PK
    uuid order_id FK, UK
    text carrier
    text tracking_number
    text status "preparing | shipped | in_transit | delivered"
    timestamptz shipped_at
    timestamptz delivered_at
    timestamptz created_at
  }

  reviews {
    uuid id PK
    uuid order_id FK, UK
    text author_id FK
    text subject_id FK
    smallint rating "CHECK 1..5"
    text comment
    timestamptz created_at
  }
```

## Legenda

| Simbolo | Significato |
| --- | --- |
| `PK` | Chiave primaria |
| `FK` | Chiave esterna |
| `UK` | Vincolo di unicità |
| `||--o{` | Uno a molti (obbligatorio) |
| `|o--o{` | Zero o uno a molti (lato nullable) |
| `||--o|` | Uno a zero o uno |

### Cardinalità in breve

- **app_users → items** (1:N): ogni utente pubblica zero o più annunci; `items.seller_id` è obbligatorio con `ON DELETE CASCADE`.
- **categories / sizes → items** (1:N opzionale): `category_id` e `size_id` sono nullable e con `ON DELETE SET NULL`.
- **items → item_photos** (1:N): fino a 6 foto per annuncio lato applicazione; `ON DELETE CASCADE`.
- **app_users ↔ items tramite favorites** (N:M): tabella ponte con chiave primaria composta `(user_id, item_id)`.
- **items → offers** (1:N) e **app_users → offers** (1:N): le offerte sono legate all'acquirente e all'oggetto.
- **items / app_users → orders** (1:N): un ordine registra acquirente e venditore; il vincolo `CHECK (buyer_id <> seller_id)` impedisce l'auto-acquisto. Logicamente un annuncio genera al massimo un ordine, ma lo schema non impone `UNIQUE(item_id)`.
- **orders → payments / shipments / reviews** (1:0..1): ognuna ha `order_id UNIQUE` con `ON DELETE CASCADE`; un ordine può quindi avere al massimo un pagamento, una spedizione e una recensione.
- **app_users → reviews** (due volte, 1:N): `author_id` (chi scrive) e `subject_id` (chi riceve), con `CHECK (author_id <> subject_id)`.

### Note

- I pagamenti sono **simulati**: `payments.provider` vale `demo` e il record serve solo a tracciare lo stato.
- Gli utenti sono gestiti da **Neon Auth**; `app_users.id` coincide con il `sub` del JWT.
- Le foto sono su **Neon Object Storage**: `item_photos.storage_key` contiene la chiave dell'oggetto nel bucket `item-photos`.
- La tabella tecnica `schema_migrations (filename PK, applied_at)` registra le migrazioni applicate e non partecipa alle relazioni.
