# GreenBasket - Smart Grocery Marketplace (Server)

REST API for GreenBasket, a multi-store grocery marketplace with three roles: Admin, Store Manager and Customer.

- Live API: https://greenbasket-server-three.vercel.app
- Live site: https://greenbasket-client-opal.vercel.app
- Client repository: https://github.com/mdraihanhossain501-cmd/greenbasket-client
- Server repository: https://github.com/mdraihanhossain501-cmd/greenbasket-server

## Key features

- Custom authentication: JWT stored in an httpOnly cookie, bcrypt password hashing, Google sign-in, role-based access control, account status checks and login rate limiting
- Catalogue: single MongoDB aggregation for search, category, store, price, stock and on-sale filters, sorting and pagination
- Orders: one order per store from a mixed cart, delivery charge rules, atomic stock reservation, safe cancel and restock, automatic expiry of unpaid online orders
- Payments: SSLCommerz sandbox with server-side validation and success, fail and cancel callbacks; Cash on Delivery becomes paid on delivery
- Dashboards data: MongoDB aggregation pipelines for customer, manager and admin statistics (totals, monthly trends, status breakdown, top products and stores)
- AI assistant: Gemini API called only from the server, answers validated against the real catalogue, with timeout, quota and rate-limit handling
- Extras: wishlist, product reviews and ratings, forgot and reset password, image upload, security headers and API rate limiting

## API overview

| Area | Base path |
| --- | --- |
| Auth | /api/auth |
| Catalogue (products, categories, stores) | /api |
| Cart | /api/cart |
| Orders | /api/orders |
| Payments | /api/payments |
| Manager (store, products, orders) | /api/manager |
| Stats | /api/stats |
| Admin | /api/admin |
| Wishlist | /api/wishlist |
| Reviews | /api/reviews |
| AI chat | /api/ai/chat |

## Tech stack

Node.js, Express, MongoDB with Mongoose, JSON Web Tokens, bcryptjs, Helmet, express-rate-limit, Multer, Nodemailer.

## Run locally

    git clone https://github.com/mdraihanhossain501-cmd/greenbasket-server.git
    cd greenbasket-server
    npm install
    cp .env.example .env
    npm run seed
    npm run seed:demo
    npm run dev

The API runs on http://localhost:5000.

## Scripts

| Script | What it does |
| --- | --- |
| npm run dev | Start with nodemon |
| npm start | Start in production mode |
| npm run seed | Create the admin account and categories |
| npm run seed:demo | Create demo stores, managers and products |
| npm run seed:customers | Create demo customers |
| npm run seed:orders | Create demo orders |
| npm run seed:reviews | Create demo reviews |

## Environment variables

Secrets are never committed. Copy .env.example to .env and fill in:

| Name | Purpose |
| --- | --- |
| PORT, NODE_ENV | Server port and environment |
| MONGODB_URI | MongoDB Atlas connection string |
| JWT_SECRET, JWT_EXPIRES_IN | Token signing secret and lifetime |
| CLIENT_URL, API_PUBLIC_URL | Public client and API addresses |
| GOOGLE_CLIENT_ID | Google OAuth web client id |
| IMGBB_API_KEY | Image hosting key |
| SSLC_STORE_ID, SSLC_STORE_PASSWORD | SSLCommerz sandbox credentials |
| DELIVERY_CHARGE, FREE_DELIVERY_ABOVE | Delivery fee rules |
| SMTP_*, MAIL_FROM | Optional email settings for password reset |
| GEMINI_API_KEY, GEMINI_MODEL | Gemini AI assistant |
| SEED_ADMIN_* | Admin account created by the seed script |

## npm packages

### Dependencies

- bcryptjs ^3.0.3
- cookie-parser ^1.4.7
- cors ^2.8.6
- dotenv ^18.0.10
- express ^5.3.0
- express-rate-limit ^8.7.6
- google-auth-library ^11.4.1
- helmet ^9.0.0
- jsonwebtoken ^9.0.3
- mongoose ^9.13.6
- morgan ^1.12.1
- multer ^2.5.0
- nodemailer ^11.3.0

### Dev dependencies

- nodemon ^3.1.14

