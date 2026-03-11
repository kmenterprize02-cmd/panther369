# panther369[README.md](https://github.com/user-attachments/files/25904102/README.md)
# Panther369 - Betting Platform

A complete betting platform with sports betting, casino games, and multi-level admin panel.

## Features

- **Multi-Level Architecture**: Super Admin → Master/Agent → User
- **Sports Betting**: Live odds from RapidAPI
- **Casino Games**: Aviator, Rummy, Chicken and more
- **Coin Wallet System**: Deposit/Withdraw with transaction history
- **Competitor Scraping**: ZenRows integration with caching
- **Responsive Design**: Dark theme with gold accents

## Tech Stack

- **Frontend**: React + TypeScript + Vite + Tailwind CSS
- **Backend**: Node.js + Express
- **Database**: MongoDB with Mongoose

## Project Structure

```
panther369/
├── backend/          # Node.js API
│   ├── config/       # Database config
│   ├── middleware/   # Auth & error handlers
│   ├── models/       # Mongoose schemas
│   ├── routes/       # API routes
│   ├── services/     # Odds & scraper services
│   └── server.js     # Entry point
├── frontend/         # React app
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── pages/
│   │   └── services/
│   └── package.json
└── README.md
```

## Quick Start

### Backend Setup

```bash
cd backend
npm install
# Update .env file with your credentials
npm run dev
```

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

## API Keys Required

- **RapidAPI**: `f21042fcdbmsh2a0985059da344dp13c4bajsndfe58e149b47`
- **ZenRows**: `3f2de558968d9938c3722b256f48b14bf7a22b71`

## Default Admin Credentials

- **Username**: superadmin
- **Password**: Panther369@Admin

## License

ISC
