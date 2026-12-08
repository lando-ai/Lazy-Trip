<div align="center">

# ✦ LazyTrip · Your Travel Secretary

### Leave the planning to us. Keep the journey for yourself.

An AI travel companion for people who want a thoughtful trip without spending hours building an itinerary.

**Set your time and budget → Answer a few personal questions → Pick places you love → Start exploring**

</div>

---

## Why LazyTrip?

Most travel guides tell you what is popular in a city. They rarely ask what matters today: **How much energy do you have? What pace feels right? What is your budget? What kind of experience are you looking for?**

LazyTrip begins with the traveler. It learns your preferences through a short questionnaire, offers more places than a single trip can fit, and lets you choose what feels right. It then builds an itinerary around time, budget, transportation, and the return journey. When plans change, the remaining route can change with you.

## How it works

| Step | You do | Your Travel Secretary does |
| --- | --- | --- |
| **01 · Set the scene** | Choose travel or errand mode, enter your destination, trip dates, budget, and starting point | Establishes the trip's boundaries |
| **02 · Share your style** | Answer seven-point preference questions and add any special requests | Builds a personal travel profile |
| **03 · Pick your places** | Browse more recommendations than your schedule can hold and save your favorites | Explains why each place may suit you |
| **04 · Get your route** | Review the timeline, transfers, and estimated costs | Plans the outbound journey, activities, and return |
| **05 · Adapt as you go** | Move to the next stop, skip a place, or record spending | Replans the rest of your day |

> **Special requests come first.** Tell the assistant that you want to hear *xiangsheng* in Tianjin, are traveling with an older relative, or want a quiet afternoon for tea.

## Getting started

### Option A · Open the web page directly

Download and extract the whole project folder, then double-click **[LazyTrip-本地版.html](LazyTrip-本地版.html)**.

1. Enter your own **Specific API key** in the page. The key is not hard-coded in the project.
2. Enter your destination, budget, departure date and time, and return date and time.
3. Search for a starting point or select one on the map, then confirm its coordinates.
4. Select **“开始了解我”** (“Get to know me”) and follow the questionnaire, place selection, and itinerary flow.

The map, geocoding, and AI features require internet access. Direct API calls from a local HTML file can also be affected by browser cross-origin rules. If your browser reports a network or CORS error, use the local server option below. **An end-to-end DeepSeek call has not yet been verified with a real API key.**

### Option B · Run the local server version

Requires Node.js 20.19 or later. From the project directory:

```powershell
npm ci
npm start
```

Open **http://127.0.0.1:5173/**. On Windows, you can also double-click **[启动 LazyTrip.cmd](启动%20LazyTrip.cmd)**; its default address is **http://127.0.0.1:5273/**. The server version and the standalone HTML are separate entry points with different interfaces and capabilities.

Optional server settings are documented in **[.env.example](.env.example)**. For example, `AMAP_WEB_KEY` enables Amap place and route services. Without it, the server version uses its configured public data sources and reference places. Never commit API keys.

## What works today

- **Personalized questions and recommendations:** The standalone page asks DeepSeek to generate seven-point preference questions, candidate places, reasons for each suggestion, and original place descriptions.
- **Trips across days and cities:** Enter full departure and return dates and times. Planning prompts include the starting point, station or airport transfers, arrival, and return.
- **Map-based starting point:** Search, click the map, or request browser location. The “Home · Jilin University Qianwei South Campus” shortcut is a starting suggestion; confirm the actual coordinates before planning.
- **Flexible itinerary:** Mark a stop complete, skip it, record spending, and request a new plan. Completed stops remain in the trip history.
- **Web research:** The standalone page attempts a DeepSeek web search before producing a structured itinerary. Search results and AI output still require verification, especially for performances, opening hours, train or flight schedules, availability, and prices.
- **Local records:** The standalone page stores non-key trip data in the current browser and can export it as JSON. Clearing browser storage may remove those records.

**Booking is not automated.** LazyTrip currently offers transportation suggestions and links for checking information; it does not buy tickets, book hotels, or order a ride. Estimated costs are planning figures, not live checkout prices.

## Where we want to take it

### 1 · Make recommendations actionable

- Open the relevant ticketing or booking platform from a specific train, flight, hotel, or performance suggestion, carrying the origin, destination, and date when the platform supports it.
- Integrate officially licensed inventory and booking APIs to show current availability, full prices, and refund rules. Until then, use external links and let the traveler verify and complete the purchase.
- Ask before choosing an overnight sleeper train or a very early airport departure.

### 2 · Become a companion throughout the trip

- Build a mobile app with departure, transfer, admission, and return reminders.
- With the traveler's permission, use location to suggest when they may have arrived at a stop. **Arrival and completion should remain separate actions** so passing by a place does not mark it as visited.
- Respond to delays, longer-than-expected visits, and spending changes with clear choices: continue, skip, rest, or replan.
- Add cross-device sync, offline itinerary access, sharing, and calendar integration.

### 3 · Add trustworthy live context

- Connect a weather service and suggest indoor alternatives during rain, heat, or strong wind.
- Where officially licensed data is available, monitor attraction crowds, restaurant queues, and opening status. If a queue becomes too long, offer a nearby alternative or adjust the order of stops.
- Show a source link and update time for each live fact, clearly separating verified data from model estimates and user-entered information.
- Track paid expenses, planned expenses, reservations, and remaining discretionary budget separately.

### 4 · Learn what travelers actually enjoy

- Distinguish between a place that was **recommended**, **liked**, **skipped**, **disliked**, or **completed**. A place suggested yesterday but never visited should remain eligible when it fits a later day.
- Include food preferences, dietary restrictions, walking tolerance, accessibility needs, reservations, and the experience a traveler wants *inside* an attraction.
- Expand planning to multi-day, multi-city, and group trips while explaining why each route was chosen.

## Project map

| File | Purpose |
| --- | --- |
| [LazyTrip-本地版.html](LazyTrip-本地版.html) | Standalone Travel Secretary web page |
| [index.html](index.html), [app.js](app.js), [styles.css](styles.css) | Local server interface |
| [server.mjs](server.mjs) | Local HTTP server and API endpoints |
| [engine.mjs](engine.mjs) | Constraint-based scheduling in the server version |
| [providers.mjs](providers.mjs) | Place and route data providers |
| [agents.mjs](agents.mjs) | Model and rule-based logic in the server version |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Detailed requirements and implementation status |

---

<div align="center">

**Less planning anxiety. More room to enjoy the journey.**

</div>
