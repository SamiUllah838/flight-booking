# FareGlide — Flight Booking System

A full-stack flight reservation web app featuring an interactive Airbus A320 seat map, fare calculation in `Rs.`, printable boarding passes and itemized receipts, booking lookup/cancellation, and an admin portal backed by Supabase and deployed on Netlify.

**Live Demo:** [https://fareglide.netlify.app/](https://fareglide.netlify.app/)

## Features

- **Interactive Airbus A320 seat map:** Select and deselect seats with live booked/available counts and smooth CSS transitions (`public/js/seatMap.js`).
- **Modular frontend architecture:** Organized into ES modules for state, UI, flight listings, fare calculation (`Rs.`), booking creation, lookup/search, admin controls, and receipts (`public/js/`).
- **Printable receipts & boarding passes:** Generates itemized tickets and booking receipts ready to print (`public/js/receipt.js`).
- **Booking lookup & cancellation:** Search existing reservations and cancel seats from either the passenger flow or the admin portal (`public/js/modules/bookingSearch.js`, `public/js/modules/lookup.js`, `public/js/modules/admin.js`).
- **Backend API & Supabase integration:** Connects to Supabase through `api/index.js` with Netlify deployment configuration in `netlify.toml`.

## Project Structure

```text
flight-booking/
├── api/
│   └── index.js                # Backend API endpoints & Netlify Functions handler
├── public/
│   ├── index.html              # Main application page
│   ├── style.css               # Layout, cabin seat map, animations, and print styles
│   ├── app.js                  # Frontend entry point
│   └── js/
│       ├── config.js           # Client configuration
│       ├── state.js            # Shared UI and booking state
│       ├── ui.js               # Interface helpers and view updates
│       ├── seatMap.js          # Airbus A320 seat selection logic
│       ├── receipt.js          # Printable receipt and boarding pass generator
│       └── modules/
│           ├── admin.js        # Admin portal seat management and cancellation
│           ├── booking.js      # Seat reservation flow
│           ├── bookingSearch.js# Reservation search
│           ├── calculator.js   # Pricing calculation helpers
│           ├── fareCalculator.js # Fare calculation in Rs.
│           ├── flights.js      # Flight data handling
│           └── lookup.js       # Ticket lookup
├── .gitignore
├── netlify.toml                # Netlify build and routing configuration
├── vercel.json                 # Vercel configuration
├── package.json
└── package-lock.json
```

## Tech Stack

- **Frontend:** HTML, CSS, JavaScript (ES Modules)
- **Backend:** Node.js (`api/index.js`)
- **Database:** Supabase
- **Version Control & Hosting:** Git, GitHub, Netlify

## Local Setup

1. Clone the repository:
   ```bash
   git clone https://github.com
   cd flight-booking
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure your local environment variables (for example in `.env`, which is ignored by Git) with your Supabase project credentials.
4. Start the local server:
   ```bash
   npm start
   ```
5. Open `http://localhost:3000/` in your browser (use the Node server rather than a static-only server so booking and cancellation API calls work).

## Deployment

Pushes and pull requests on GitHub trigger Netlify builds and Deploy Previews using `netlify.toml`. Configure the same Supabase environment variables in your Netlify site settings before deploying.


## License

This project is licensed under the [MIT License](LICENSE).
