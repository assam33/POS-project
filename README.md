# Shop POS — Setup Guide

A touchscreen point-of-sale app for your shop, styled after your current till
system: category buttons, item grid, running cart, VAT calculation, Cash/Card
payment, and receipt printing.

**All data is stored in a real SQL database (SQLite)** on a small local
server that runs on your till/PC — no internet required, and you can run
your own SQL queries against it directly if you like (`server/pos.db`).

---

## 1. What's in this folder

```
ShopPOS/
├── index.html          ← the app screen
├── css/style.css
├── js/config.js         ← points the app at your server's address
├── js/db.js             ← talks to the backend API
├── js/app.js            ← app behaviour
├── server/
│   ├── server.js         ← Node.js + Express backend (the actual server)
│   ├── schema.sql         ← SQL database structure (tables)
│   ├── package.json
│   └── pos.db             ← created automatically on first run (your database)
└── README.md
```

Copy the **whole `ShopPOS` folder** (including `server/`) to the till — it's
all one deployment.

---

## 2. Requirements

Install **Node.js** on the till/PC once (free): https://nodejs.org (choose
the "LTS" version). This gives you the `node` and `npm` commands used below.

---

## 3. First-time setup (run once)

1. Copy the `ShopPOS` folder to the device, e.g. `C:\ShopPOS\`.
2. Open a terminal / Command Prompt **inside the `server` folder**:
   - Windows: open the `server` folder in File Explorer, click the address
     bar, type `cmd`, press Enter.
3. Run:
   ```
   npm install
   ```
   This downloads the small set of packages the server needs (one-time,
   needs internet for this step only).
4. Start the server:
   ```
   npm start
   ```
   You should see:
   ```
   Shop POS backend running → http://localhost:3000
   ```
   This also creates your database file `server/pos.db` automatically with
   a starter menu the first time it runs.
5. Open a browser (Chrome recommended) and go to:
   ```
   http://localhost:3000
   ```
   The till screen loads. **Keep the terminal window open** — closing it
   stops the server (and the app).

---

## 4. Run it every day

Each time you turn on the till, you need the server running before the app
works. Two ways to do this:

**Manual:** open the `server` folder, open a terminal there, run `npm start`,
then open `http://localhost:3000` in the browser.

**Automatic (recommended) — Windows:**
1. Create a text file `start-pos.bat` inside the `server` folder with:
   ```bat
   @echo off
   cd /d "%~dp0"
   start "" http://localhost:3000
   npm start
   ```
2. Right-click `start-pos.bat` → **Create shortcut**.
3. Press `Win + R`, type `shell:startup`, press Enter, and copy the shortcut
   into that Startup folder.
4. The server will now start automatically (with the till screen opening in
   Chrome) every time the device turns on.

For a full-screen kiosk look, also make a Chrome kiosk shortcut pointing to
`http://localhost:3000` instead of a `file:///` path:
```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --app=http://localhost:3000
```

---

## 5. Multiple tills sharing one database (optional)

If your shop has more than one till/counter and you want them to **share
live data** (same products, same sales list):

1. Run the server (Section 3) on **one** device only — this is now your
   "server machine."
2. On that server machine, find its local network IP address:
   - Windows: Command Prompt → `ipconfig` → note the **IPv4 Address**
     (e.g. `192.168.1.50`).
3. On **every other till**, open `ShopPOS/js/config.js` in a text editor
   and change:
   ```js
   window.POS_API_BASE = 'http://localhost:3000/api';
   ```
   to:
   ```js
   window.POS_API_BASE = 'http://192.168.1.50:3000/api';
   ```
   (using the server machine's real IP).
4. On those other tills, you don't need to run `npm start` — just open
   `index.html` directly (or `http://192.168.1.50:3000` in a browser).
5. Make sure all devices are on the **same WiFi/network**, and that
   Windows Firewall allows Node.js / port 3000 on the server machine.

---

## 6. Using SQL directly (optional, for you)

The database is a standard SQLite file at `server/pos.db`. You can inspect
or query it with any SQLite tool, e.g.:

- **DB Browser for SQLite** (free GUI): https://sqlitebrowser.org
- Or the command line: `sqlite3 server/pos.db` then run SQL like
  `SELECT * FROM sales ORDER BY date DESC LIMIT 10;`

The table structure is in `server/schema.sql`. Key tables:
`products`, `categories`, `customers`, `sales`, `sale_items`,
`held_transactions`, `settings`.

⚠️ Stop the server before editing the database file directly with another
tool, to avoid write conflicts.

---

## 7. First-time setup inside the app

Open the app and tap **Back Office** (top-left) to configure it for your
shop:

- **Shop Settings tab** — shop name, address, phone, currency, VAT rate
  (default 15%). Appears on every printed receipt.
- **Categories tab** — add/remove the category buttons on the left menu.
- **Products tab** — add each item with name, price, category, optional
  SKU/barcode. Delete the sample items once you've added your own.

---

## 8. Daily use

| Action | How |
|---|---|
| Add item to bill | Tap category → tap item |
| Change quantity | Select the row in the cart, then **Change Qty** |
| Remove an item | Select the row, then **Delete Item** (or the ✕) |
| Discount one item | Select it, then **Item Disc.** — choose flat/% off, or **Finish / Remove Discount** to undo |
| Discount whole bill | **Bill Disc.** |
| Hold a bill | **Hold Trans**, resume later with **Load Trans** |
| Search / scan barcode | Type or scan into the search box above the cart |
| Take payment | **Cash (F1)** or **Card / Pay (F2)** → confirm → receipt prints automatically |
| Reprint a past bill | **Bill Reprint (F3)** |
| Today's sales total | **Sales List** |
| End of day totals | **Close Shift** |
| Lock the screen | **Lock Screen** (default PIN: `1234`, change in Back Office → Shop Settings) |

Keyboard shortcuts: `F1` Cash · `F2` Card · `F3` Reprint · `F4` Open Drawer ·
`F5` Load Held · `Esc` New Transaction.

---

## 9. Printing receipts

Confirming a payment opens the print dialog automatically. Connect a
receipt/thermal printer, set it as Windows' default printer, and set the
print dialog's paper size to match your roll (e.g. 80mm) with headers/
footers disabled.

---

## 10. Backing up your data

Your entire database is the single file **`server/pos.db`**. To back up:

1. Stop the server (close the terminal window, or `Ctrl+C`).
2. Copy `server/pos.db` to a USB drive or cloud folder — do this regularly
   (daily/weekly).
3. To restore on a new device: install Node.js, copy the whole `ShopPOS`
   folder including `server/`, replace `server/pos.db` with your backup
   copy, then `npm install` and `npm start`.

---

## 11. Setting up a new/second device later

1. Copy the whole `ShopPOS` folder (with `server/`) to the new device.
2. Follow Section 3 to install Node.js and run the server there — or, if
   it should share data with an existing till, follow Section 5 instead
   (point its `config.js` at the existing server's IP, no local server
   needed on that device).

---

## 12. Customizing further

- Edit `server/schema.sql` / query `server/pos.db` directly with SQL to
  bulk-load products, categories, or historical data.
- Edit `css/style.css` → the `:root` section to change colors.
- Edit `index.html` → the two `<div class="mark">` elements to change the
  logo letter.

If you'd like more features later (staff logins, inventory/stock tracking,
kitchen order tickets, or hosting the database on the internet so you can
check sales from your phone anywhere), those can be built as a next step.

