// ===== POS Server connection settings =====
// If the server runs on THIS SAME device, leave this as localhost.
//
// If you have MULTIPLE TILLS sharing ONE server on your shop's network,
// change this on every till EXCEPT the one running the server, to that
// server's IP address, e.g.:
//   window.POS_API_BASE = 'http://192.168.1.50:3000/api';
//
// Find the server machine's IP with: (Windows) ipconfig  →  "IPv4 Address"

window.POS_API_BASE = 'http://localhost:3000/api';
