# Облік

Особистий облік доходів: зарплата, чай, видане на руки, записане в борг, витрати.
Next.js + Postgres (Neon), вхід за PIN, верстка під телефон.

## Локально

```bash
npm install
cp .env.example .env.local   # задати APP_PIN та AUTH_SECRET
npm run dev
```

Без `DATABASE_URL` дані лежать у файловій базі `.data/` (PGlite).

## Vercel

Змінні середовища: `APP_PIN`, `AUTH_SECRET`, `DATABASE_URL` (Neon з Vercel Marketplace).

## Історія з Excel

```bash
python3 scripts/xlsx_to_json.py "шлях/до/таблиці.xlsx"   # створює data/seed-2026.json
DATABASE_URL=... node scripts/seed.mjs                    # або «Ще → Імпорт історії» у застосунку
```

Файли з даними (`data/*.json`, `.data/`, `.env*`) у git не потрапляють.
