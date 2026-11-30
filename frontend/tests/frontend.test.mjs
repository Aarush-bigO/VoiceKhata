import test from "node:test";
import assert from "node:assert/strict";

// Mirror csvCell logic from BentoTabs.tsx to verify formula-injection neutralization
function csvCell(value) {
  let str = String(value ?? "");
  if (/^[\s\t\r]*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
}

test("csvCell neutralizes Excel/Sheets formula injection payloads", () => {
  assert.equal(csvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
  assert.equal(csvCell("  +1+1"), `"'  +1+1"`);
  assert.equal(csvCell("-2+3"), `"'-2+3"`);
  assert.equal(csvCell("@SUM(A1:A2)"), `"'@SUM(A1:A2)"`);
  assert.equal(csvCell('Sharma "Ji"'), `"Sharma ""Ji"""`);
  assert.equal(csvCell(null), `""`);
});

test("formatINR formats Indian lakh/thousand grouping cleanly", () => {
  assert.equal(formatINR(150000), "₹1,50,000");
  assert.equal(formatINR(8000), "₹8,000");
  assert.equal(formatINR(0), "₹0");
});
