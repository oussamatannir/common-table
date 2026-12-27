# Database schema

The tables as defined in [01_schema.sql](../src/db/sql/01_schema.sql).

```mermaid
erDiagram
    person ||--o| dietitian : "is"
    person ||--o| cook : "is"
    person ||--o| client : "is"
    dietitian ||--o{ client : "looks after"
    client ||--o{ client_allergy : "has"
    allergen ||--o{ client_allergy : "listed in"
    ingredient ||--o{ ingredient_allergen : "contains"
    allergen ||--o{ ingredient_allergen : "found in"
    dietitian ||--o{ meal : "writes"
    meal ||--o{ meal_slot : "suits"
    meal ||--o{ meal_ingredient : "made of"
    ingredient ||--o{ meal_ingredient : "used in"
    client ||--o{ plan_entry : "is planned"
    meal ||--o{ plan_entry : "served as"
    cook |o--o{ plan_entry : "cooks"
    dietitian ||--o{ visit : "holds"
    client ||--o{ visit : "books"
    client ||--o{ weight_log : "logs"
    person ||--o{ message : "sends"
    person ||--o{ message : "receives"
    ingredient ||--o{ stock_delivery : "delivered as"
    cook ||--o{ stock_delivery : "receives"

    clock {
        boolean only_row PK
        date today
    }
    person {
        integer person_id PK
        text full_name
        person_role role
    }
    dietitian {
        integer person_id PK, FK
        person_role role FK
        text qualification
    }
    cook {
        integer person_id PK, FK
        person_role role FK
        text station
    }
    client {
        integer person_id PK, FK
        person_role role FK
        integer dietitian_id FK
        date birth_date
        integer height_cm
        integer target_kcal
        date starts_on
        date ends_on
    }
    allergen {
        integer allergen_id PK
        text name UK
    }
    client_allergy {
        integer client_id PK, FK
        integer allergen_id PK, FK
    }
    ingredient {
        integer ingredient_id PK
        text name UK
        text unit
        numeric kcal_per_100
        numeric protein_per_100
        numeric carbs_per_100
        numeric fat_per_100
        numeric price_per_100
        numeric stock
        numeric reorder_at
        integer fdc_id
        text source
    }
    ingredient_allergen {
        integer ingredient_id PK, FK
        integer allergen_id PK, FK
    }
    meal {
        integer meal_id PK
        text slug UK
        text name UK
        text description
        integer created_by FK
        boolean active
    }
    meal_slot {
        integer meal_id PK, FK
        meal_time slot PK
    }
    meal_ingredient {
        integer meal_id PK, FK
        integer ingredient_id PK, FK
        numeric quantity
    }
    plan_entry {
        integer entry_id PK
        integer client_id FK "unique with day and slot"
        date day
        meal_time slot
        integer meal_id FK
        ticket_status status
        text note
        integer cooked_by FK
    }
    visit {
        integer visit_id PK
        integer dietitian_id FK
        integer client_id FK
        timestamp starts_at
        integer minutes
        visit_status status
        text note
        tsrange during "generated"
    }
    weight_log {
        integer client_id PK, FK
        date day PK
        numeric kg
    }
    message {
        integer message_id PK
        integer sender_id FK
        integer recipient_id FK
        text body
        timestamp sent_at
    }
    stock_delivery {
        integer delivery_id PK
        integer ingredient_id FK
        numeric quantity
        date received_on
        integer received_by FK
    }
```

| Table | What it holds |
|---|---|
| `clock` | One row with the demo's current day, which every "today" rule reads. |
| `person` | Everyone at the table, each with a name and a role. |
| `dietitian` | The people who plan meals and see clients. |
| `cook` | The kitchen staff. |
| `client` | Members, each with one dietitian, a daily energy target and a membership period. |
| `allergen` | The allergens the kitchen tracks. |
| `client_allergy` | Which client must never be served which allergen. |
| `ingredient` | Nutrition, price and stock for each ingredient. |
| `ingredient_allergen` | Which allergens each ingredient contains. |
| `meal` | A dish on the menu, without stored calories, cost or allergens. |
| `meal_slot` | The times of day a meal suits. |
| `meal_ingredient` | The recipe, as the amount of each ingredient in one portion. |
| `plan_entry` | A planned meal, which is also the kitchen's ticket. |
| `visit` | Appointments, with no two open visits overlapping for one dietitian. |
| `weight_log` | One weigh-in per client per day. |
| `message` | Short notes between a client and their dietitian. |
| `stock_delivery` | What arrived, when, and who took it in. |
